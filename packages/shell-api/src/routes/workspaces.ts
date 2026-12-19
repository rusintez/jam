import { Hono, type Context } from "hono";
import {
  zCreateWorkspaceInput,
  zRenameWorkspaceInput,
  zWorkspaceApprovalPolicyInput,
  zWorkspaceModelInput,
} from "../contracts";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import {
  clearWorkspaceImage,
  createWorkspace,
  deleteWorkspace,
  getWorkspaceImage,
  renameWorkspace,
  setWorkspaceApprovalPolicy,
  setWorkspaceImage,
  setWorkspaceModel,
} from "../workspaces/management";

const workspaces = new Hono<AppEnv>();

const errorStatus = (error: ShellServiceError) => {
  if (
    error.status === 401 ||
    error.status === 403 ||
    error.status === 404 ||
    error.status === 409 ||
    error.status === 413
  ) {
    return error.status;
  }
  return 400;
};

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    return c.json({ error: error.message }, errorStatus(error));
  }
  throw error;
};

workspaces.post("/workspaces", async c => {
  try {
    const parsed = zCreateWorkspaceInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json({ error: "Invalid workspace name" }, 400);
    return c.json(
      await createWorkspace(c.env, c.get("user"), parsed.data.name),
      201,
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.patch("/workspaces/:workspaceId", async c => {
  try {
    const parsed = zRenameWorkspaceInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json({ error: "Invalid workspace name" }, 400);
    return c.json(
      await renameWorkspace(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data.name,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.patch("/workspaces/:workspaceId/model", async c => {
  try {
    const parsed = zWorkspaceModelInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid model" }, 400);
    return c.json(
      await setWorkspaceModel(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.patch("/workspaces/:workspaceId/approval-policy", async c => {
  try {
    const parsed = zWorkspaceApprovalPolicyInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) {
      return c.json({ error: "Invalid approval policy" }, 400);
    }
    return c.json(
      await setWorkspaceApprovalPolicy(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data.approvalPolicy,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.delete("/workspaces/:workspaceId", async c => {
  try {
    return c.json(
      await deleteWorkspace(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.put("/workspaces/:workspaceId/image", async c => {
  try {
    const form = await c.req.raw.formData().catch(() => null);
    const uploaded = form?.get("file");
    if (!(uploaded instanceof File)) {
      return c.json({ error: "Image file is required" }, 400);
    }
    const bytes = await uploaded.arrayBuffer();
    return c.json(
      await setWorkspaceImage(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        { bytes, contentType: uploaded.type },
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.delete("/workspaces/:workspaceId/image", async c => {
  try {
    return c.json(
      await clearWorkspaceImage(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.get("/workspaces/:workspaceId/image", async c => {
  try {
    const object = await getWorkspaceImage(
      c.env,
      c.get("user"),
      c.req.param("workspaceId") ?? "",
    );
    return new Response(object.body, {
      headers: {
        "content-type":
          object.httpMetadata?.contentType ?? "application/octet-stream",
        "cache-control": "private, max-age=300",
      },
    });
  } catch (error) {
    return fail(c, error);
  }
});

export { workspaces };
