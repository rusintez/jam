import { z } from "zod";

export const zBoardRole = z.enum(["owner", "editor", "viewer"]);
export type IBoardRole = z.infer<typeof zBoardRole>;

export const zBoardPoint = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});
export type IBoardPoint = z.infer<typeof zBoardPoint>;

export const zBoardSize = z.object({
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

export const zBoardObjectKind = z.enum([
  "sticky",
  "rect",
  "ellipse",
  "diamond",
  "text",
  "image",
  "section",
]);
export type IBoardObjectKind = z.infer<typeof zBoardObjectKind>;

export const zBoardConnectorSide = z.enum(["n", "e", "s", "w"]);
export const zBoardConnectorJoin = z.enum(["straight", "curve", "elbow"]);
export const zBoardConnectorCap = z.enum([
  "none",
  "arrow",
  "circle",
  "diamond",
]);
export const zBoardTextAlign = z.enum(["left", "center", "right"]);
export const zBoardFontSize = z.enum(["xs", "s", "m", "l", "xl"]);

export const zBoardObject = z.object({
  id: z.string().min(1).max(120),
  kind: zBoardObjectKind,
  text: z.string().max(200_000),
  html: z.string().max(8_000_000).optional(),
  autoWidth: z.boolean().optional(),
  color: z.string().min(1).max(80),
  textColor: z.string().max(80).optional(),
  align: zBoardTextAlign.optional(),
  fontSize: zBoardFontSize.optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});
export type IBoardObject = z.infer<typeof zBoardObject>;

export const zBoardConnector = z.object({
  id: z.string().min(1).max(120),
  from: z.object({
    objectId: z.string().min(1).max(120),
    side: zBoardConnectorSide,
  }),
  to: z.object({
    objectId: z.string().min(1).max(120),
    side: zBoardConnectorSide,
  }),
  join: zBoardConnectorJoin.optional(),
  dash: z.enum(["solid", "dashed"]).optional(),
  color: z.string().max(80).optional(),
  start: zBoardConnectorCap.optional(),
  end: zBoardConnectorCap.optional(),
  waypoints: z.array(zBoardPoint).max(500).optional(),
  label: z.string().max(500).optional(),
  labelAt: z.number().min(0).max(1).optional(),
});
export type IBoardConnector = z.infer<typeof zBoardConnector>;

export const zBoardGroup = z.object({
  id: z.string().min(1).max(120),
  objectIds: z.array(z.string().min(1).max(120)).max(5_000),
});
export type IBoardGroup = z.infer<typeof zBoardGroup>;

export const zBoardDoc = z
  .object({
    version: z.literal(1),
    title: z.string().min(1).max(200),
    objects: z.record(z.string(), zBoardObject),
    connectors: z.array(zBoardConnector).max(2_000),
    sizes: z.record(z.string(), zBoardSize),
    order: z.array(z.string().min(1).max(120)).max(5_000),
    groups: z.array(zBoardGroup).max(1_000).optional(),
  })
  .superRefine((doc, ctx) => {
    const ids = new Set(doc.order);
    if (ids.size !== doc.order.length) {
      ctx.addIssue({
        code: "custom",
        message: "Object order contains duplicates",
        path: ["order"],
      });
    }
    for (const id of doc.order) {
      if (!doc.objects[id] || !doc.sizes[id]) {
        ctx.addIssue({
          code: "custom",
          message: `Missing object or size for ${id}`,
          path: ["order"],
        });
      }
    }
    for (const connector of doc.connectors) {
      if (
        !doc.objects[connector.from.objectId] ||
        !doc.objects[connector.to.objectId]
      ) {
        ctx.addIssue({
          code: "custom",
          message: `Connector ${connector.id} references a missing object`,
          path: ["connectors"],
        });
      }
    }
  });
export type IBoardDoc = z.infer<typeof zBoardDoc>;

export const zBoardSnapshot = z.object({
  doc: zBoardDoc,
  positions: z.record(z.string(), zBoardPoint),
});
export type IBoardSnapshot = z.infer<typeof zBoardSnapshot>;

export const zBoardTemplate = z.enum([
  "blank",
  "brainstorm",
  "kanban",
  "retro",
]);
export type IBoardTemplate = z.infer<typeof zBoardTemplate>;

export const zBoardCreateInput = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  linkThreadId: z.string().min(1).optional(),
  projectId: z.string().min(1).nullable().optional(),
  template: zBoardTemplate.optional(),
});
export type IBoardCreateInput = z.infer<typeof zBoardCreateInput>;

export const zBoardRenameInput = z.object({
  title: z.string().trim().min(1).max(200),
});
export type IBoardRenameInput = z.infer<typeof zBoardRenameInput>;

export const zBoardSummary = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  projectId: z.string().nullable().optional(),
  title: z.string().min(1),
  role: zBoardRole,
  thumbnailRev: z.number().int().optional(),
  updatedAt: z.number().int().nonnegative(),
  createdAt: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  openCommentCount: z.number().int().nonnegative(),
});
export type IBoardSummary = z.infer<typeof zBoardSummary>;

export const zBoardList = z.object({
  boards: z.array(zBoardSummary),
});
export type IBoardList = z.infer<typeof zBoardList>;

export const zBoardSaveResult = z.object({
  rev: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type IBoardSaveResult = z.infer<typeof zBoardSaveResult>;

export const zBoardAsset = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
});
export type IBoardAsset = z.infer<typeof zBoardAsset>;

export const zBoardThreadLink = z.object({
  threadId: z.string().min(1),
  title: z.string().min(1),
  readOnly: z.boolean(),
  access: z.object({
    inspect: z.boolean(),
    use: z.boolean(),
    write: z.boolean(),
  }),
});
export type IBoardThreadLink = z.infer<typeof zBoardThreadLink>;

export const zBoardLinkList = z.object({
  links: z.array(zBoardThreadLink),
});
export type IBoardLinkList = z.infer<typeof zBoardLinkList>;

export const zBoardVersion = z.object({
  id: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  label: z.string().nullable(),
  size: z.number().int().nonnegative(),
  author: z
    .object({
      name: z.string().nullable().optional(),
      email: z.string(),
    })
    .nullable(),
});
export type IBoardVersion = z.infer<typeof zBoardVersion>;

export const zBoardVersionList = z.object({
  versions: z.array(zBoardVersion),
});
export type IBoardVersionList = z.infer<typeof zBoardVersionList>;

export const zBoardCommentAuthor = z.object({
  id: z.string().min(1),
  email: z.string(),
  name: z.string().nullable().optional(),
  picture: z.string().nullable().optional(),
});
export type IBoardCommentAuthor = z.infer<typeof zBoardCommentAuthor>;

export const zBoardCommentMessage = z.object({
  id: z.string().min(1),
  body: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  author: zBoardCommentAuthor,
});
export type IBoardCommentMessage = z.infer<typeof zBoardCommentMessage>;

export const zBoardCommentThread = z.object({
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  createdBy: z.string().min(1),
  resolvedAt: z.number().int().nonnegative().nullable(),
  objectId: z.string().nullable(),
  offsetX: z.number().finite().nullable(),
  offsetY: z.number().finite().nullable(),
  unread: z.boolean().optional(),
  messages: z.array(zBoardCommentMessage),
});
export type IBoardCommentThread = z.infer<typeof zBoardCommentThread>;

export const zBoardCommentCreate = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  body: z.string().trim().min(1).max(2_000),
  objectId: z.string().max(120).optional(),
  offsetX: z.number().finite().optional(),
  offsetY: z.number().finite().optional(),
  sendToAgent: z.boolean().optional(),
  threadId: z.string().min(1).optional(),
});
export type IBoardCommentCreate = z.infer<typeof zBoardCommentCreate>;

export const zBoardCommentReply = z.object({
  body: z.string().trim().min(1).max(2_000),
  sendToAgent: z.boolean().optional(),
  threadId: z.string().min(1).optional(),
});
export type IBoardCommentReply = z.infer<typeof zBoardCommentReply>;

export const zBoardCommentResolve = z.object({
  resolved: z.boolean(),
});
export type IBoardCommentResolve = z.infer<typeof zBoardCommentResolve>;

export const zBoardEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("comment.created"),
    thread: zBoardCommentThread,
  }),
  z.object({
    type: z.literal("comment.updated"),
    thread: zBoardCommentThread,
  }),
  z.object({
    type: z.literal("comment.deleted"),
    threadId: z.string().min(1),
  }),
  z.object({
    type: z.literal("board.renamed"),
    title: z.string().min(1),
  }),
]);
export type IBoardEvent = z.infer<typeof zBoardEvent>;

export const zBoardWsServer = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("welcome"),
    rev: z.number().int().nonnegative(),
    snapshot: zBoardSnapshot.nullable(),
  }),
  z.object({
    t: z.literal("snapshot"),
    rev: z.number().int().nonnegative(),
    snapshot: zBoardSnapshot,
  }),
  z.object({
    t: z.literal("presence"),
    users: z.array(
      z.object({
        clientId: z.string(),
        userId: z.string().optional(),
        name: z.string(),
        color: z.string().optional(),
        picture: z.string().optional(),
      }),
    ),
  }),
  z.object({
    t: z.literal("cursor"),
    clientId: z.string(),
    name: z.string(),
    color: z.string().optional(),
    picture: z.string().optional(),
    editing: z.string().nullable().optional(),
    cursor: zBoardPoint,
  }),
  z.object({ t: z.literal("event"), event: zBoardEvent }),
  z.object({ t: z.literal("pong") }),
]);
export type IBoardWsServer = z.infer<typeof zBoardWsServer>;
