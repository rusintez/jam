import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zGoogleConnectCapabilities = z.object({
  gmailLabels: z.boolean(),
  gmailSend: z.boolean(),
  calendarAppCreated: z.boolean(),
  calendarPublicEvents: z.boolean(),
  driveFile: z.boolean(),
  docs: z.boolean(),
  sheets: z.boolean(),
  slides: z.boolean(),
  meetSpaceSettings: z.boolean(),
});
export type IGoogleConnectCapabilities = z.infer<
  typeof zGoogleConnectCapabilities
>;

export const zGoogleConnectStatus = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  googleEmail: z.string().nullable(),
  scopes: z.array(z.string()),
  capabilities: zGoogleConnectCapabilities,
  limitations: z.array(z.string()),
  connectedAt: zTimestamp.nullable(),
  needsReconnect: z.boolean(),
  lastError: z.string().nullable(),
});
export type IGoogleConnectStatus = z.infer<typeof zGoogleConnectStatus>;

export const zMicrosoftConnectCapabilities = z.object({
  mailRead: z.boolean(),
  mailSend: z.boolean(),
  mailDrafts: z.boolean(),
  calendar: z.boolean(),
  drive: z.boolean(),
  docs: z.boolean(),
});
export type IMicrosoftConnectCapabilities = z.infer<
  typeof zMicrosoftConnectCapabilities
>;

export const zMicrosoftConnectStatus = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  microsoftEmail: z.string().nullable(),
  scopes: z.array(z.string()),
  capabilities: zMicrosoftConnectCapabilities,
  limitations: z.array(z.string()),
  connectedAt: zTimestamp.nullable(),
  needsReconnect: z.boolean(),
  lastError: z.string().nullable(),
});
export type IMicrosoftConnectStatus = z.infer<typeof zMicrosoftConnectStatus>;
