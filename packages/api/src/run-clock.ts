import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

type Run = {
  docId: string;
  runId: string;
  deadline: number;
};

export class RunClock extends DurableObject<Env> {
  async fetch(request: Request) {
    const url = new URL(request.url);
    if (url.pathname === "/arm") return this.arm(request);
    if (url.pathname === "/clear") return this.clear(request);
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private async arm(request: Request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    const run = (await request.json().catch(() => null)) as Run | null;
    if (!run?.docId || !run.runId || !run.deadline) {
      return Response.json({ error: "Invalid run" }, { status: 400 });
    }
    await this.ctx.storage.put("run", run);
    await this.ctx.storage.setAlarm(
      Math.min(run.deadline, Date.now() + 15_000),
    );
    return Response.json({ ok: true });
  }

  private async clear(request: Request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    const body = (await request.json().catch(() => null)) as {
      runId?: string;
    } | null;
    const run = await this.ctx.storage.get<Run>("run");
    if (run && run.runId === body?.runId) {
      await this.ctx.storage.delete("run");
      await this.ctx.storage.deleteAlarm();
    }
    return Response.json({ ok: true });
  }

  async alarm() {
    const run = await this.ctx.storage.get<Run>("run");
    if (!run) return;
    const stub = this.env.AGENT.get(this.env.AGENT.idFromName(run.docId));
    const headers = {
      "x-uikit-doc-id": run.docId,
      "x-uikit-role": "owner",
    };
    if (Date.now() >= run.deadline) {
      await stub.fetch("https://agent.internal/timeout", {
        method: "POST",
        headers,
      });
      await this.ctx.storage.delete("run");
      return;
    }
    const response = await stub
      .fetch("https://agent.internal/recover", { method: "POST", headers })
      .catch(() => null);
    const data = response
      ? ((await response.json()) as { running?: boolean })
      : {};
    if (data.running === false) {
      await this.ctx.storage.delete("run");
      return;
    }
    await this.ctx.storage.setAlarm(
      Math.min(run.deadline, Date.now() + 15_000),
    );
  }
}
