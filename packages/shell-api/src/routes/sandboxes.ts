import { Hono, type Context } from "hono";
import {
  zRenameWorkspaceInput,
  zWorkspaceDesktopSession,
  type IWorkspaceDesktopState,
} from "../contracts";
import type { AppEnv } from "../env";
import { writeAudit } from "../mcp/service/core";
import { deleteSprite, readSandboxFile } from "../sandboxes/client";
import {
  createShellTab,
  deleteShellTab,
  listShellTabs,
  openShellBridge,
  requireShellSandboxAccess,
} from "../sandboxes/shell";
import {
  deleteSandboxRows,
  listWorkspaceSandboxRows,
  promoteSandboxDefault,
  renameSandboxRecord,
  toSandboxSummary,
} from "../sandboxes/store";
import { createDesktopSession, ensureDesktop } from "../workspaces/desktop";
import { notifyWorkspace } from "../workspace/notify";
import {
  ensureWorkspaceRuntime,
  getWorkspaceRuntime,
  listWorkspaceFiles,
  requireWorkspaceSandbox,
} from "../workspaces/runtime";
import { ShellServiceError } from "../mcp/service/core";

const sandboxes = new Hono<AppEnv>();

const errorStatus = (error: ShellServiceError) => {
  const status = error.status;
  if (
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 502 ||
    status === 503
  ) {
    return status;
  }
  return 400;
};

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    return c.json({ error: error.message }, errorStatus(error));
  }
  throw error;
};

const requireAccess = (c: Context<AppEnv>) =>
  requireWorkspaceSandbox(
    c.env,
    c.get("userId"),
    c.req.param("workspaceId") ?? "",
    c.req.param("sandboxId") ?? "",
  );

sandboxes.get(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/shell/ws",
  async c => {
    try {
      const access = await requireShellSandboxAccess(
        c.env,
        c.get("userId"),
        c.req.param("workspaceId") ?? "",
        c.req.param("sandboxId") ?? "",
      );
      return await openShellBridge(c.env, access, c.get("user"), {
        rows: c.req.query("rows"),
        cols: c.req.query("cols"),
        tabId: c.req.query("tabId"),
      });
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.get(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/shell/tabs",
  async c => {
    try {
      const access = await requireShellSandboxAccess(
        c.env,
        c.get("userId"),
        c.req.param("workspaceId") ?? "",
        c.req.param("sandboxId") ?? "",
      );
      return c.json({ tabs: await listShellTabs(c.env, access) });
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.post(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/shell/tabs",
  async c => {
    try {
      const access = await requireShellSandboxAccess(
        c.env,
        c.get("userId"),
        c.req.param("workspaceId") ?? "",
        c.req.param("sandboxId") ?? "",
      );
      return c.json({
        tab: await createShellTab(c.env, access, c.get("user")),
      });
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.delete(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/shell/tabs/:tabId",
  async c => {
    try {
      const access = await requireShellSandboxAccess(
        c.env,
        c.get("userId"),
        c.req.param("workspaceId") ?? "",
        c.req.param("sandboxId") ?? "",
      );
      await deleteShellTab(c.env, access, c.req.param("tabId") ?? "");
      return c.json({ closed: true });
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.get(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/files",
  async c => {
    try {
      const access = await requireAccess(c);
      return c.json(await listWorkspaceFiles(c.env, access));
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.get("/workspaces/:workspaceId/sandboxes/:sandboxId/file", async c => {
  try {
    const access = await requireAccess(c);
    const path = c.req.query("path")?.trim() ?? "";
    if (!path) return c.json({ error: "path is required" }, 400);
    await ensureWorkspaceRuntime(c.env, access);
    const content = await readSandboxFile(
      c.env,
      access.workspaceId,
      access.sandbox.id,
      path,
    );
    const max = 200_000;
    const truncated = content.length > max;
    return c.json({
      path: path.replace(/^\/workspace\/?/, "") || path,
      content: truncated ? content.slice(0, max) : content,
      truncated,
    });
  } catch (error) {
    return fail(c, error);
  }
});

sandboxes.get(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/runtime",
  async c => {
    try {
      const access = await requireAccess(c);
      return c.json(await getWorkspaceRuntime(c.env, access));
    } catch (error) {
      return fail(c, error);
    }
  },
);

const parseRetry = async (request: Request) => {
  const body = (await request.json().catch(() => ({}))) as { retry?: unknown };
  return body.retry === true;
};

const desktopResult = (state: IWorkspaceDesktopState) => state;

sandboxes.post(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/desktop",
  async c => {
    try {
      const access = await requireAccess(c);
      const retry = await parseRetry(c.req.raw);
      const state = await ensureDesktop(
        c.env,
        c.get("userId"),
        access.workspaceId,
        access.sandbox.id,
        retry,
      );
      return c.json(desktopResult(state));
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.post(
  "/workspaces/:workspaceId/sandboxes/:sandboxId/desktop/session",
  async c => {
    try {
      const access = await requireAccess(c);
      const result = await createDesktopSession(
        c.env,
        c.get("userId"),
        access.workspaceId,
        access.sandbox.id,
      );
      c.header("Set-Cookie", result.cookie);
      return c.json(zWorkspaceDesktopSession.parse(result.session));
    } catch (error) {
      return fail(c, error);
    }
  },
);

sandboxes.patch("/workspaces/:workspaceId/sandboxes/:sandboxId", async c => {
  try {
    const access = await requireAccess(c);
    const parsed = zRenameWorkspaceInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json({ error: "Invalid workspace name" }, 400);
    const existing = await listWorkspaceSandboxRows(
      c.env.DB,
      access.workspaceId,
    );
    const duplicate = existing.some(
      row =>
        row.id !== access.sandbox.id &&
        row.name.toLowerCase() === parsed.data.name.toLowerCase(),
    );
    if (duplicate) {
      return c.json(
        { error: "A workspace with that name already exists" },
        409,
      );
    }
    await renameSandboxRecord(c.env.DB, access.sandbox.id, parsed.data.name);
    await notifyWorkspace(c.env, access.workspaceId, {
      type: "workspace.refresh",
    });
    await writeAudit(c.env, c.get("user"), {
      workspaceId: access.workspaceId,
      accountId: access.accountId,
      kind: "workspace.renamed",
      data: { sandboxId: access.sandbox.id, name: parsed.data.name },
    });
    return c.json(
      toSandboxSummary({ ...access.sandbox, name: parsed.data.name }),
    );
  } catch (error) {
    return fail(c, error);
  }
});

sandboxes.delete("/workspaces/:workspaceId/sandboxes/:sandboxId", async c => {
  try {
    const access = await requireAccess(c);
    const rows = await listWorkspaceSandboxRows(c.env.DB, access.workspaceId);
    if (rows.length <= 1) {
      return c.json({ error: "At least one workspace is required" }, 409);
    }
    if (access.sandbox.isDefault) {
      const next = rows.find(row => row.id !== access.sandbox.id);
      if (next) await promoteSandboxDefault(c.env.DB, next.id);
    }
    await deleteSandboxRows(c.env.DB, access.sandbox.id);
    await deleteSprite(c.env, access.workspaceId, access.sandbox.id);
    await notifyWorkspace(c.env, access.workspaceId, {
      type: "workspace.refresh",
    });
    await writeAudit(c.env, c.get("user"), {
      workspaceId: access.workspaceId,
      accountId: access.accountId,
      kind: "workspace.deleted",
      data: { sandboxId: access.sandbox.id, name: access.sandbox.name },
    });
    return c.json({ ok: true });
  } catch (error) {
    return fail(c, error);
  }
});

export { sandboxes };
