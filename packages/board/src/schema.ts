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

export type IPoint = z.infer<typeof zPoint>;
export type ISize = z.infer<typeof zSize>;
export type IViewport = z.infer<typeof zViewport>;
