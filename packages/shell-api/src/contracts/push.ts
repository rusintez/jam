import { z } from "zod";

export const zPushConfig = z.object({
  enabled: z.boolean(),
  publicKey: z.string().min(1).nullable(),
});
export type IPushConfig = z.infer<typeof zPushConfig>;

export const zPushSubscribeInput = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});
export type IPushSubscribeInput = z.infer<typeof zPushSubscribeInput>;

export const zPushSubscribeResult = z.object({
  ok: z.literal(true),
  id: z.string().min(1),
});
export type IPushSubscribeResult = z.infer<typeof zPushSubscribeResult>;

export const zPushTestInput = z.object({
  workspaceId: z.string().min(1).optional(),
});
export type IPushTestInput = z.infer<typeof zPushTestInput>;

export const zPushTestResult = z.object({
  configured: z.boolean(),
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});
export type IPushTestResult = z.infer<typeof zPushTestResult>;
