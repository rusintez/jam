import { z } from "zod";
import {
  googleJson,
  googleUrl,
  withGoogleToken,
  type IGoogleApiOptions,
} from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";
import { orDefault } from "../values";
import { gmailSendTool } from "./gmail-send";

export * from "./gmail-send";

const GMAIL_ORIGIN = "https://gmail.googleapis.com";

type IGmailLabel = {
  id?: string;
  name?: string;
  type?: string;
  labelListVisibility?: string;
  messageListVisibility?: string;
  messagesTotal?: number;
  messagesUnread?: number;
  threadsTotal?: number;
  threadsUnread?: number;
};

const labelView = (label: IGmailLabel) => ({
  id: orDefault(label.id, ""),
  name: orDefault(label.name, ""),
  type: orDefault(label.type, "user"),
  labelListVisibility: orDefault(label.labelListVisibility, null),
  messageListVisibility: orDefault(label.messageListVisibility, null),
  messagesTotal: orDefault(label.messagesTotal, 0),
  messagesUnread: orDefault(label.messagesUnread, 0),
  threadsTotal: orDefault(label.threadsTotal, 0),
  threadsUnread: orDefault(label.threadsUnread, 0),
});

const labelsUrl = (labelId?: string) =>
  googleUrl(
    GMAIL_ORIGIN,
    `/gmail/v1/users/me/labels${labelId ? `/${encodeURIComponent(labelId)}` : ""}`,
  );

export const listGmailLabels = async (options: IGoogleApiOptions) => {
  const data = await googleJson<{ labels?: IGmailLabel[] }>(
    options,
    "GET",
    labelsUrl(),
  );
  return { labels: (data?.labels ?? []).map(labelView) };
};

export const createGmailLabel = async (
  options: IGoogleApiOptions,
  input: {
    name: string;
    labelListVisibility?: string;
    messageListVisibility?: string;
  },
) => {
  const data = await googleJson<IGmailLabel>(options, "POST", labelsUrl(), {
    name: input.name,
    ...(input.labelListVisibility
      ? { labelListVisibility: input.labelListVisibility }
      : {}),
    ...(input.messageListVisibility
      ? { messageListVisibility: input.messageListVisibility }
      : {}),
  });
  return { label: labelView(data ?? {}) };
};

export const updateGmailLabel = async (
  options: IGoogleApiOptions,
  input: {
    labelId: string;
    name?: string;
    labelListVisibility?: string;
    messageListVisibility?: string;
  },
) => {
  const body: Record<string, string> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.labelListVisibility !== undefined) {
    body.labelListVisibility = input.labelListVisibility;
  }
  if (input.messageListVisibility !== undefined) {
    body.messageListVisibility = input.messageListVisibility;
  }
  const data = await googleJson<IGmailLabel>(
    options,
    "PATCH",
    labelsUrl(input.labelId),
    body,
  );
  return { label: labelView(data ?? {}) };
};

export const deleteGmailLabel = async (
  options: IGoogleApiOptions,
  labelId: string,
) => {
  await googleJson<void>(options, "DELETE", labelsUrl(labelId));
  return { deleted: true, labelId };
};

const labelListVisibility = z
  .enum(["labelShow", "labelShowIfUnread", "labelHide"])
  .describe("Whether the label appears in Gmail's label list.");

const messageListVisibility = z
  .enum(["show", "hide"])
  .describe("Whether messages with this label appear in the message list.");

const createSchema = z.object({
  name: z.string().trim().min(1).max(225),
  labelListVisibility: labelListVisibility.optional(),
  messageListVisibility: messageListVisibility.optional(),
});

const updateSchema = z.object({
  labelId: z.string().trim().min(1),
  name: z.string().trim().min(1).max(225).optional(),
  labelListVisibility: labelListVisibility.optional(),
  messageListVisibility: messageListVisibility.optional(),
});

export const gmailTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "gmail_labels_list",
    title: "List Gmail labels",
    description:
      "List Gmail labels and label visibility settings. Non-sensitive Gmail access grants label management only; message bodies and drafts are intentionally unavailable.",
    replay: "safe",
    service: "gmail",
    inputSchema: z.object({}),
    execute: ctx => withGoogleToken(ctx, options => listGmailLabels(options)),
  }),
  defineGoogleTool({
    name: "gmail_labels_create",
    title: "Create Gmail label",
    description:
      "Create a user Gmail label. Requires the non-sensitive gmail.labels scope; cannot read messages or create drafts.",
    replay: "unsafe",
    service: "gmail",
    inputSchema: createSchema,
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createGmailLabel(options, input)),
  }),
  defineGoogleTool({
    name: "gmail_labels_update",
    title: "Update Gmail label",
    description:
      "Rename a Gmail label or change its visibility. Requires the non-sensitive gmail.labels scope.",
    replay: "unsafe",
    service: "gmail",
    inputSchema: updateSchema,
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => updateGmailLabel(options, input)),
  }),
  defineGoogleTool({
    name: "gmail_labels_delete",
    title: "Delete Gmail label",
    description:
      "Delete a user Gmail label. Destructive: removes the label from matching messages.",
    replay: "unsafe",
    service: "gmail",
    inputSchema: z.object({ labelId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => deleteGmailLabel(options, input.labelId)),
  }),
  gmailSendTool,
];
