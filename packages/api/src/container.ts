import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

type ExecRequest = {
  command?: string;
  cwd?: string;
};

type ParsedCommand = { command: string; cwd: string };

export class WorkspaceHost extends DurableObject<Env> {
  private readonly previews = new Map<
    number,
    { kill(signal?: number): void }
  >();
  private lastSnapshotError = "";
  private lastRestoreError = "";
  private lastArchiveError = "";
  private lastArchiveBytes = 0;

  private async container() {
    const container = this.ctx.container;
    if (!container) throw new Error("Container binding unavailable");
    if (!container.running) {
      const snapshot = await this.ctx.storage.get<{
        id: string;
        size: number;
        name?: string;
      }>("containerSnapshot");
      const image = (container as unknown as { images: { base: unknown } })
        .images.base;
      let restored = Boolean(snapshot);
      try {
        container.start(
          (snapshot
            ? { containerSnapshot: snapshot, enableInternet: true }
            : { image, enableInternet: true }) as never,
        );
        await container.setInactivityTimeout(300_000);
      } catch (error) {
        this.lastRestoreError =
          error instanceof Error ? error.message : String(error);
        restored = false;
        await this.ctx.storage.delete("containerSnapshot");
        container.start({ image, enableInternet: true } as never);
      }
      if (!restored) await this.restoreArchive(container);
    }
    return container;
  }

  private archiveKey() {
    return `workspace/${this.ctx.id.toString()}.tar.gz`;
  }

  private async archiveWorkspace() {
    if (!this.ctx.container?.running) return;
    const process = await this.ctx.container.exec(
      [
        "bash",
        "-lc",
        "cd /workspace && tar -czf - --exclude=node_modules --exclude=.git --exclude=.cache . | base64 -w0",
      ],
      { cwd: "/workspace", env: { HOME: "/workspace", TERM: "dumb" } },
    );
    const output = await process.output();
    if (output.exitCode !== 0) {
      throw new Error(new TextDecoder().decode(output.stderr).slice(0, 500));
    }
    const encoded = new TextDecoder().decode(output.stdout);
    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    await this.env.WORKSPACES.put(this.archiveKey(), bytes, {
      httpMetadata: { contentType: "application/gzip" },
    });
    this.lastArchiveBytes = bytes.byteLength;
  }

  private async restoreArchive(
    container: NonNullable<typeof this.ctx.container>,
  ) {
    const object = await this.env.WORKSPACES.get(this.archiveKey());
    if (!object?.body) return;
    const process = await container.exec(
      ["bash", "-lc", "cd /workspace && tar -xzf -"],
      {
        cwd: "/workspace",
        env: { HOME: "/workspace", TERM: "dumb" },
        stdin: object.body,
      } as never,
    );
    await process.output();
  }

  private async snapshotWorkspace() {
    if (!this.ctx.container?.running) {
      this.lastSnapshotError = "container not running";
      return;
    }
    try {
      const snapshot = await this.ctx.container.snapshotContainer({
        name: "workspace",
      });
      console.log("workspace snapshot", snapshot);
      await this.ctx.storage.put("containerSnapshot", snapshot);
      await this.archiveWorkspace().catch(error => {
        this.lastArchiveError =
          error instanceof Error ? error.message : String(error);
      });
    } catch (error) {
      this.lastSnapshotError =
        error instanceof Error ? error.message : String(error);
      console.error("workspace snapshot failed", error);
    }
  }

  private parse(body: ExecRequest | null): ParsedCommand | Response {
    const command = body?.command?.trim();
    if (!command) {
      return Response.json({ error: "Command is required" }, { status: 400 });
    }
    if (command.length > 4_000) {
      return Response.json({ error: "Command is too long" }, { status: 413 });
    }
    return {
      command,
      cwd: body?.cwd?.startsWith("/workspace") ? body.cwd : "/workspace",
    };
  }

  private async execute({ command, cwd }: ParsedCommand) {
    const container = await this.container();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const process = await container.exec(["bash", "-lc", command], {
        cwd,
        env: { HOME: "/workspace", TERM: "dumb" },
      });
      timeout = setTimeout(() => process.kill(15), 120_000);
      const output = await process.output();
      const decode = (value: ArrayBuffer) =>
        new TextDecoder().decode(value).slice(0, 12_000);
      const result = {
        exitCode: output.exitCode,
        stdout: decode(output.stdout),
        stderr: decode(output.stderr),
      };
      await this.snapshotWorkspace();
      return Response.json(result);
    } catch (error) {
      return Response.json(
        {
          error: error instanceof Error ? error.message : "Command failed",
          stdout: "",
          stderr: "",
          exitCode: 124,
        },
        { status: 500 },
      );
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  private async preview(request: Request, port: number) {
    const target = new URL(request.url);
    const path = target.pathname.replace(`/preview/${port}`, "") || "/";
    const upstream = `http://127.0.0.1:${port}${path}${target.search}`;
    const headers = new Headers(request.headers);
    headers.delete("host");
    const init: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }
    const container = await this.container();
    return container.getTcpPort(port).fetch(new Request(upstream, init));
  }

  private parsePreview(body: { command?: string; port?: number } | null) {
    const command = body?.command?.trim();
    const port = Number(body?.port);
    if (!command || !Number.isInteger(port) || port < 1024 || port > 65535) {
      return Response.json(
        { error: "A command and a port above 1023 are required" },
        { status: 400 },
      );
    }
    return { command, port };
  }

  private async startPreview(request: Request) {
    const body = (await request.json().catch(() => null)) as {
      command?: string;
      port?: number;
    } | null;
    const parsed = this.parsePreview(body);
    if (parsed instanceof Response) return parsed;
    this.previews.get(parsed.port)?.kill(15);
    const container = await this.container();
    const process = await container.exec(["bash", "-lc", parsed.command], {
      cwd: "/workspace",
      env: { HOME: "/workspace", TERM: "dumb" },
    });
    this.previews.set(parsed.port, process);
    void process.output().catch(() => undefined);
    const ready = await this.waitForPort(parsed.port);
    if (ready) await this.snapshotWorkspace();
    return ready
      ? Response.json({ ok: true, port: parsed.port })
      : Response.json(
          { error: "The server did not start listening" },
          { status: 502 },
        );
  }

  private async waitForPort(port: number) {
    const container = await this.container();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const response = await container
          .getTcpPort(port)
          .fetch(new Request(`http://127.0.0.1:${port}/`));
        if (response) return true;
      } catch {
        // The server is still starting.
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return false;
  }

  private async special(request: Request, url: URL) {
    const preview = /^\/preview\/(\d+)(?:\/|$)/.exec(url.pathname);
    if (preview) return this.preview(request, Number(preview[1]));
    return this.admin(request, url);
  }

  private async admin(request: Request, url: URL) {
    if (url.pathname === "/start-preview") return this.previewRoute(request);
    if (url.pathname === "/restart") return this.restartRoute(request);
    if (url.pathname === "/reset") return this.resetRoute(request);
    if (url.pathname === "/debug") return this.debugRoute();
    return undefined;
  }

  private async previewRoute(request: Request) {
    return request.method === "POST" ? this.startPreview(request) : undefined;
  }

  private async restartRoute(request: Request) {
    if (request.method !== "POST") return undefined;
    await this.ctx.container?.destroy();
    return Response.json({ ok: true });
  }

  private async resetRoute(request: Request) {
    if (request.method !== "POST") return undefined;
    await this.ctx.container?.destroy();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (!this.ctx.container?.running) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    await this.ctx.storage.delete("containerSnapshot");
    return Response.json({ ok: true, running: this.ctx.container?.running });
  }

  private async debugRoute() {
    return Response.json({
      running: this.ctx.container?.running ?? false,
      snapshot: await this.ctx.storage.get("containerSnapshot"),
      snapshotError: this.lastSnapshotError,
      restoreError: this.lastRestoreError,
      archiveError: this.lastArchiveError,
      archiveKey: this.archiveKey(),
      archiveBytes: this.lastArchiveBytes,
      archiveHead: Boolean(await this.env.WORKSPACES.head(this.archiveKey())),
    });
  }

  async fetch(request: Request) {
    const url = new URL(request.url);
    const special = await this.special(request, url);
    if (special) return special;
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    const body = (await request.json().catch(() => null)) as ExecRequest | null;
    const parsed = this.parse(body);
    return parsed instanceof Response ? parsed : this.execute(parsed);
  }
}
