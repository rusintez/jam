import { z } from "zod";

export const zPoint = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const zSize = z.object({
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

export const zViewport = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().finite().positive(),
});

export const zObjectKind = z.enum([
  "sticky",
  "rect",
  "ellipse",
  "diamond",
  "text",
  "image",
  "section",
]);

export const zConnectorSide = z.enum(["n", "e", "s", "w"]);
export const zConnectorJoin = z.enum(["straight", "curve", "elbow"]);
export const zConnectorCap = z.enum(["none", "arrow", "circle", "diamond"]);
export const zTextAlign = z.enum(["left", "center", "right"]);
export const zFontSize = z.enum(["xs", "s", "m", "l", "xl"]);

export const zBoardObject = z.object({
  id: z.string().min(1).max(120),
  kind: zObjectKind,
  text: z.string().max(200_000),
  html: z.string().max(8_000_000).optional(),
  autoWidth: z.boolean().optional(),
  color: z.string().min(1).max(80),
  textColor: z.string().max(80).optional(),
  align: zTextAlign.optional(),
  fontSize: zFontSize.optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const zConnector = z.object({
  id: z.string().min(1).max(120),
  from: z.object({
    objectId: z.string().min(1).max(120),
    side: zConnectorSide,
  }),
  to: z.object({
    objectId: z.string().min(1).max(120),
    side: zConnectorSide,
  }),
  join: zConnectorJoin.optional(),
  dash: z.enum(["solid", "dashed"]).optional(),
  color: z.string().max(80).optional(),
  start: zConnectorCap.optional(),
  end: zConnectorCap.optional(),
  waypoints: z.array(zPoint).max(500).optional(),
  label: z.string().max(500).optional(),
  labelAt: z.number().min(0).max(1).optional(),
});

export const zBoardGroup = z.object({
  id: z.string().min(1).max(120),
  objectIds: z.array(z.string().min(1).max(120)).max(5_000),
});

export const zBoardDoc = z
  .object({
    version: z.literal(1),
    title: z.string().min(1).max(200),
    objects: z.record(z.string(), zBoardObject),
    connectors: z.array(zConnector).max(2_000),
    sizes: z.record(z.string(), zSize),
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

export const zBoardSnapshot = z.object({
  doc: zBoardDoc,
  positions: z.record(z.string(), zPoint),
});

export const zCreateDoc = z.object({
  title: z.string().trim().min(1).max(200).optional(),
});

export const zRenameDoc = z.object({
  title: z.string().trim().min(1).max(200),
});

export const zShareSettings = z.object({
  shareRole: z.enum(["private", "viewer", "editor"]),
});

export const zDocSummary = z.object({
  id: z.string(),
  title: z.string(),
  role: z.enum(["owner", "editor", "viewer"]),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  thumbnailRev: z.number().int().optional(),
  thumbnailUpdatedAt: z.number().int().optional(),
});

export type IPoint = z.infer<typeof zPoint>;
export type ISize = z.infer<typeof zSize>;
export type IViewport = z.infer<typeof zViewport>;
export type IBoardDoc = z.infer<typeof zBoardDoc>;
export type IBoardSnapshot = z.infer<typeof zBoardSnapshot>;
export type IDocSummary = z.infer<typeof zDocSummary>;
