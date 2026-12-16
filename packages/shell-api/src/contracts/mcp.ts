import { z } from "zod";

export const zMcpToken = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  lastUsedAt: z.number().int().nonnegative().nullable(),
});
export type IMcpToken = z.infer<typeof zMcpToken>;

export const zCreateMcpTokenInput = z.object({
  name: z.string().trim().max(80).optional(),
});
export type ICreateMcpTokenInput = z.infer<typeof zCreateMcpTokenInput>;

export const zMcpTokenCreated = zMcpToken.extend({
  token: z.string().min(1),
  url: z.string().min(1),
});
export type IMcpTokenCreated = z.infer<typeof zMcpTokenCreated>;

export const zMcpTokenRevoked = z.object({
  revoked: z.boolean(),
  id: z.string().min(1),
});
export type IMcpTokenRevoked = z.infer<typeof zMcpTokenRevoked>;
