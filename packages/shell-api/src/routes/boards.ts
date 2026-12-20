import { Hono, type Context } from "hono";
import {
  shouldSendCommentToAgent,
  tagCommentForAgent,
  zBoardCommentCreate,
  zBoardCommentReply,
  zBoardCommentResolve,
  zBoardCreateInput,
  zBoardRenameInput,
  zBoardSnapshot,
  type IBoardCommentCreate,
  type IBoardCommentMessage,
  type IBoardCommentReply,
  type IBoardCommentThread,
} from "../contracts";
import { getThreadAccess, type IThreadAccess } from "../db/threads";
import type { AppEnv } from "../env";
import { ShellServiceError, writeAudit } from "../mcp/service/core";
import { notifyBoardComment } from "../push/store";
import {
  dispatchBoardCommentAgent,
  resolveBoardCommentThread,
} from "../boards/agent-comments";
import {
  readBoardAsset,
  readBoardThumbnail,
  storeBoardAsset,
  storeBoardThumbnail,
} from "../boards/assets";
import {
  createBoardComment,
  deleteBoardComment,
  getBoardCommentThread,
  listBoardComments,
  markBoardCommentRead,
  replyBoardComment,
  resolveBoardComment,
} from "../boards/comments";
import {
  archiveBoard,
  boardStub,
  createBoard,
  getBoardAccess,
  createBoardVersion,
  getBoardSnapshot,
  getBoardShare,
  listBoardLinks,
  listBoardVersions,
  listBoards,
  renameBoard,
  requireBoardAccess,
  restoreBoardVersion,
  saveBoardSnapshot,
  setBoardShare,
  toBoardSummary,
  type IBoardAccess,
} from "../boards/store";

const boards = new Hono<AppEnv>();

const auditBoardComment = (
  c: Context<AppEnv>,
  board: IBoardAccess["board"],
  threadId: string | null,
  kind: string,
  data: Record<string, unknown>,
) =>
  writeAudit(c.env, c.get("user"), {
    workspaceId: board.workspace_id,
    accountId: board.account_id,
    threadId,
    kind,
    data: { boardId: board.id, ...data },
  });

const commentThreadTarget = (
  c: Context<AppEnv>,
  boardId: string,
  preferredThreadId?: string,
) =>
  resolveBoardCommentThread({
    env: c.env,
    userId: c.get("userId"),
    boardId,
    preferredThreadId,
  });

const notifyBoardCommentMessage = async (
  c: Context<AppEnv>,
  board: IBoardAccess["board"],
  thread: IThreadAccess | null,
  commentThread: IBoardCommentThread,
  message: IBoardCommentMessage,
) => {
  if (!thread) return;
  await notifyBoardComment(c.env, {
    workspaceId: board.workspace_id,
    threadId: thread.thread.id,
    boardId: board.id,
    boardTitle: board.title,
    commentThreadId: commentThread.id,
    comment: message,
  }).catch(error => console.error("board comment push failed", error));
};

const dispatchBoardAgent = async (
  c: Context<AppEnv>,
  access: IBoardAccess,
  thread: IThreadAccess | null,
  commentThread: IBoardCommentThread,
  message: IBoardCommentMessage,
  rootMessageId: string,
  rootBody?: string,
) => {
  if (!thread || thread.thread.read_only) return;
  const user = c.get("user");
  await dispatchBoardCommentAgent({
    env: c.env,
    board: {
      id: access.board.id,
      title: access.board.title,
      workspaceId: access.board.workspace_id,
    },
    commentThread,
    message,
    rootMessageId,
    ...(rootBody ? { rootBody } : {}),
    thread,
    actor: { id: user.id, name: user.name, picture: user.picture },
    principal: access.isPrincipal,
  }).catch(error => console.error("board comment agent trigger failed", error));
};

type ICreateBoardCommentTarget = {
  access: IBoardAccess;
  sendToAgent: boolean;
  thread: IBoardCommentThread;
  target: IThreadAccess | null;
};

type IReplyBoardCommentTarget = {
  access: IBoardAccess;
  sendToAgent: boolean;
  existing: IBoardCommentThread | null;
  result: { message: IBoardCommentMessage; thread: IBoardCommentThread };
  target: IThreadAccess | null;
};

const createBoardCommentTarget = async (
  c: Context<AppEnv>,
  boardId: string,
  input: IBoardCommentCreate,
): Promise<ICreateBoardCommentTarget> => {
  const access = await requireBoardAccess(c.env, c.get("userId"), boardId);
  const sendToAgent = shouldSendCommentToAgent(input);
  const body = input.sendToAgent ? tagCommentForAgent(input.body) : input.body;
  const thread = await createBoardComment(
    c.env,
    c.get("userId"),
    access.board.id,
    { ...input, body },
  );
  const target = await commentThreadTarget(c, access.board.id, input.threadId);
  return { access, sendToAgent, thread, target };
};

const recordCreatedBoardComment = async (
  c: Context<AppEnv>,
  data: ICreateBoardCommentTarget,
) => {
  const { access, sendToAgent, thread, target } = data;
  const message = thread.messages[0];
  if (!message) return;
  await auditBoardComment(
    c,
    access.board,
    target?.thread.id ?? null,
    "board.comment_created",
    { commentThreadId: thread.id, messageId: message.id },
  );
  await notifyBoardCommentMessage(c, access.board, target, thread, message);
  if (sendToAgent) {
    await dispatchBoardAgent(c, access, target, thread, message, message.id);
  }
};

const replyBoardCommentTarget = async (
  c: Context<AppEnv>,
  boardId: string,
  threadId: string,
  input: IBoardCommentReply,
): Promise<IReplyBoardCommentTarget> => {
  const access = await requireBoardAccess(c.env, c.get("userId"), boardId);
  const sendToAgent = shouldSendCommentToAgent(input);
  const body = input.sendToAgent ? tagCommentForAgent(input.body) : input.body;
  const existing = await getBoardCommentThread(
    c.env,
    access.board.id,
    threadId,
  );
  const result = await replyBoardComment(
    c.env,
    c.get("userId"),
    access.board.id,
    threadId,
    body,
  );
  const target = await commentThreadTarget(c, access.board.id, input.threadId);
  return { access, sendToAgent, existing, result, target };
};

const replyAgentContext = (data: IReplyBoardCommentTarget) => {
  const root = data.existing?.messages[0];
  if (!root || root.id === data.result.message.id) {
    return { rootMessageId: data.result.message.id };
  }
  return { rootMessageId: root.id, rootBody: root.body };
};

const recordRepliedBoardComment = async (
  c: Context<AppEnv>,
  data: IReplyBoardCommentTarget,
) => {
  const { access, sendToAgent, result, target } = data;
  await auditBoardComment(
    c,
    access.board,
    target?.thread.id ?? null,
    "board.comment_created",
    {
      commentThreadId: result.thread.id,
      messageId: result.message.id,
    },
  );
  await notifyBoardCommentMessage(
    c,
    access.board,
    target,
    result.thread,
    result.message,
  );
  if (!sendToAgent) return;
  const root = replyAgentContext(data);
  await dispatchBoardAgent(
    c,
    access,
    target,
    result.thread,
    result.message,
    root.rootMessageId,
    root.rootBody,
  );
};

const failRoute = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    const status = [401, 403, 404, 409, 413].includes(error.status)
      ? (error.status as 401 | 403 | 404 | 409 | 413)
      : 400;
    return c.json({ error: error.message }, status);
  }
  const message =
    error instanceof Error ? error.message : "Could not update board";
  if (message.includes("comments need")) return c.json({ error: message }, 404);
  return c.json({ error: message }, 400);
};

boards.get("/workspaces/:workspaceId/boards", async c => {
  try {
    const items = await listBoards(
      c.env,
      c.get("userId"),
      c.req.param("workspaceId"),
      c.req.query("threadId") || undefined,
    );
    return c.json({ boards: items });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/workspaces/:workspaceId/boards", async c => {
  const parsed = zBoardCreateInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid board" }, 400);
  try {
    return c.json(
      await createBoard(
        c.env,
        c.get("user"),
        c.req.param("workspaceId"),
        parsed.data,
      ),
      201,
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/threads/:threadId/boards", async c => {
  const threadId = c.req.param("threadId");
  const access = await getThreadAccess(c.env.DB, c.get("userId"), threadId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  try {
    return c.json({
      boards: await listBoards(
        c.env,
        c.get("userId"),
        access.thread.workspace_id,
        threadId,
      ),
    });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/links", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    return c.json({ links: await listBoardLinks(c.env, access.board.id) });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/share", async c => {
  try {
    return c.json(
      await getBoardShare(c.env, c.get("user"), c.req.param("boardId")),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/share", async c => {
  try {
    return c.json(
      await setBoardShare(c.env, c.get("user"), c.req.param("boardId"), true),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.delete("/boards/:boardId/share", async c => {
  try {
    return c.json(
      await setBoardShare(c.env, c.get("user"), c.req.param("boardId"), false),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId", async c => {
  const access = await getBoardAccess(
    c.env,
    c.get("userId"),
    c.req.param("boardId"),
  );
  if (!access) return c.json({ error: "Board not found" }, 404);
  return c.json(toBoardSummary(access.board, access.role));
});

boards.patch("/boards/:boardId", async c => {
  const parsed = zBoardRenameInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid board title" }, 400);
  try {
    return c.json(
      await renameBoard(
        c.env,
        c.get("user"),
        c.req.param("boardId"),
        parsed.data.title,
      ),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/archive", async c => {
  try {
    return c.json(
      await archiveBoard(c.env, c.get("user"), c.req.param("boardId")),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/snapshot", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const data = await getBoardSnapshot(c.env, access.board.id);
    return c.json(data);
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.put("/boards/:boardId/snapshot", async c => {
  const parsed = zBoardSnapshot.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid board snapshot" }, 400);
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
      true,
    );
    const saved = await saveBoardSnapshot(
      c.env,
      access.board.id,
      parsed.data,
      access.role,
      c.req.header("if-match") ?? undefined,
      c.get("user"),
    );
    return c.json(saved);
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/versions", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    return c.json(await listBoardVersions(c.env, access.board.id));
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/versions", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
      true,
    );
    return c.json(
      await createBoardVersion(c.env, access.board.id, c.get("user")),
      201,
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/versions/:versionId/restore", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
      true,
    );
    return c.json(
      await restoreBoardVersion(
        c.env,
        access.board.id,
        c.req.param("versionId"),
        c.get("user"),
      ),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/ws", async c => {
  const access = await getBoardAccess(
    c.env,
    c.get("userId"),
    c.req.param("boardId"),
  );
  if (!access) return c.json({ error: "Board not found" }, 404);
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
    return c.json({ error: "Expected a WebSocket upgrade" }, 400);
  }
  const headers = new Headers(c.req.raw.headers);
  for (const key of Array.from(headers.keys())) {
    if (key.toLowerCase().startsWith("x-shell-")) headers.delete(key);
  }
  headers.set("x-shell-user-id", c.get("userId"));
  headers.set("x-shell-user-name", c.get("user").name);
  headers.set("x-shell-role", access.role);
  if (c.get("user").picture) {
    headers.set("x-shell-user-picture", c.get("user").picture!);
  }
  const stub = boardStub(c.env, access.board.id);
  return stub.fetch(
    new Request("https://board.internal/ws", { method: "GET", headers }),
  );
});

boards.post("/boards/:boardId/assets", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
      true,
    );
    const form = await c.req.raw.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: "Expected an image file" }, 400);
    }
    const asset = await storeBoardAsset(c.env, {
      boardId: access.board.id,
      workspaceId: access.board.workspace_id,
      uploadedBy: c.get("userId"),
      file,
    });
    return c.json(asset, { status: 201 });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/assets/:assetId", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const object = await readBoardAsset(c.env, {
      boardId: access.board.id,
      workspaceId: access.board.workspace_id,
      assetId: c.req.param("assetId"),
    });
    if (!object) return c.json({ error: "Not found" }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("cache-control", "private, max-age=31536000, immutable");
    headers.set("x-content-type-options", "nosniff");
    headers.set("cross-origin-resource-policy", "same-origin");
    headers.set(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    );
    return new Response(object.body, { headers });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/thumbnail", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
      true,
    );
    const result = await storeBoardThumbnail(c.env, {
      boardId: access.board.id,
      workspaceId: access.board.workspace_id,
      contentType: c.req.header("content-type") ?? "",
      body: await c.req.arrayBuffer(),
    });
    return c.json(result);
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/thumbnail", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const object = await readBoardThumbnail(c.env, access.board.id);
    if (!object) return c.json({ error: "Not found" }, 404);
    return new Response(object.body, {
      headers: {
        "content-type": object.httpMetadata?.contentType ?? "image/webp",
        "cache-control": "private, max-age=300",
      },
    });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.get("/boards/:boardId/comments", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const includeResolved = c.req.query("resolved") === "1";
    return c.json({
      threads: await listBoardComments(
        c.env,
        access.board.id,
        includeResolved,
        c.get("userId"),
      ),
    });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/comments", async c => {
  const parsed = zBoardCommentCreate.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid comment" }, 400);
  try {
    const flow = await createBoardCommentTarget(
      c,
      c.req.param("boardId"),
      parsed.data,
    );
    await recordCreatedBoardComment(c, flow);
    return c.json({ thread: flow.thread }, { status: 201 });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/comments/:threadId/messages", async c => {
  const parsed = zBoardCommentReply.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid reply" }, 400);
  try {
    const flow = await replyBoardCommentTarget(
      c,
      c.req.param("boardId"),
      c.req.param("threadId"),
      parsed.data,
    );
    await recordRepliedBoardComment(c, flow);
    return c.json({
      message: flow.result.message,
      thread: flow.result.thread,
    });
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.post("/boards/:boardId/comments/:threadId/read", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    return c.json(
      await markBoardCommentRead(
        c.env,
        c.get("userId"),
        access.board.id,
        c.req.param("threadId"),
      ),
    );
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.patch("/boards/:boardId/comments/:threadId", async c => {
  const parsed = zBoardCommentResolve.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid update" }, 400);
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const updated = await resolveBoardComment(
      c.env,
      c.get("userId"),
      access.board.id,
      c.req.param("threadId"),
      parsed.data.resolved,
    );
    await auditBoardComment(c, access.board, null, "board.comment_updated", {
      commentThreadId: updated.id,
      resolved: parsed.data.resolved,
    });
    return c.json(updated);
  } catch (error) {
    return failRoute(c, error);
  }
});

boards.delete("/boards/:boardId/comments/:threadId", async c => {
  try {
    const access = await requireBoardAccess(
      c.env,
      c.get("userId"),
      c.req.param("boardId"),
    );
    const result = await deleteBoardComment(
      c.env,
      c.get("userId"),
      access.board.id,
      c.req.param("threadId"),
      access.role === "owner",
    );
    await auditBoardComment(c, access.board, null, "board.comment_deleted", {
      commentThreadId: c.req.param("threadId"),
    });
    return c.json(result);
  } catch (error) {
    return failRoute(c, error);
  }
});

export { boards };
