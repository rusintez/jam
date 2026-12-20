import { Hono } from "hono";
import { readBoardAsset } from "../boards/assets";
import { publicBoardByToken } from "../boards/store";
import type { AppEnv } from "../env";

const publicBoards = new Hono<AppEnv>();

export const rewritePublicAssetUrls = (
  snapshot: unknown,
  boardId: string,
  token: string,
) =>
  JSON.parse(
    JSON.stringify(snapshot).replaceAll(
      `/api/shell/boards/${encodeURIComponent(boardId)}/assets/`,
      `/api/public/boards/${encodeURIComponent(token)}/assets/`,
    ),
  ) as unknown;

publicBoards.get("/:token", async c => {
  const data = await publicBoardByToken(c.env, c.req.param("token"));
  if (!data?.snapshot) return c.json({ error: "Board not found" }, 404);
  return c.json({
    title: data.board.title,
    snapshot: rewritePublicAssetUrls(
      data.snapshot,
      data.board.id,
      c.req.param("token"),
    ),
  });
});

publicBoards.get("/:token/assets/:assetId", async c => {
  const data = await publicBoardByToken(c.env, c.req.param("token"));
  if (!data) return c.json({ error: "Board not found" }, 404);
  const object = await readBoardAsset(c.env, {
    boardId: data.board.id,
    workspaceId: data.board.workspace_id,
    assetId: c.req.param("assetId"),
  });
  if (!object) return c.json({ error: "Asset not found" }, 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("cache-control", "public, max-age=300");
  return new Response(object.body, { headers });
});

export { publicBoards };
