import { z } from "zod";
import {
  microsoftGraphUrl,
  microsoftJson,
  withMicrosoftToken,
  type IMicrosoftApiOptions,
} from "../microsoft-http";
import {
  defineMicrosoftTool,
  type IMicrosoftToolDefinition,
} from "../microsoft-types";
import { orDefault } from "../values";

const SELECT_FIELDS =
  "id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,isRead,hasAttachments,bodyPreview,webLink,conversationId";

const SELECT_FULL =
  "id,subject,from,toRecipients,ccRecipients,bccRecipients,receivedDateTime,sentDateTime,isRead,hasAttachments,body,webLink,conversationId,internetMessageId";

type IGraphEmailAddress = {
  emailAddress?: { address?: string; name?: string };
};

type IGraphMessage = {
  id?: string;
  subject?: string;
  bodyPreview?: string;
  body?: { contentType?: string; content?: string };
  from?: IGraphEmailAddress;
  toRecipients?: IGraphEmailAddress[];
  ccRecipients?: IGraphEmailAddress[];
  bccRecipients?: IGraphEmailAddress[];
  receivedDateTime?: string;
  sentDateTime?: string;
  isRead?: boolean;
  hasAttachments?: boolean;
  webLink?: string;
  conversationId?: string;
  internetMessageId?: string;
};

const addressList = (value: string | string[]) =>
  Array.isArray(value) ? value : [value];

const recipientList = (value: string | string[]) =>
  addressList(value).map(address => ({ emailAddress: { address } }));

const addressesOf = (list?: IGraphEmailAddress[]) =>
  (list ?? [])
    .map(item => item.emailAddress?.address)
    .filter((value): value is string => Boolean(value));

const senderOf = (value?: IGraphEmailAddress) => ({
  address: value?.emailAddress?.address ?? null,
  name: value?.emailAddress?.name ?? null,
});

const messageSummary = (message: IGraphMessage) => ({
  id: orDefault(message.id, ""),
  subject: orDefault(message.subject, ""),
  from: senderOf(message.from),
  to: addressesOf(message.toRecipients),
  cc: addressesOf(message.ccRecipients),
  receivedDateTime: orDefault(message.receivedDateTime, null),
  sentDateTime: orDefault(message.sentDateTime, null),
  isRead: orDefault(message.isRead, null),
  hasAttachments: orDefault(message.hasAttachments, null),
  bodyPreview: orDefault(message.bodyPreview, ""),
  webLink: orDefault(message.webLink, null),
  conversationId: orDefault(message.conversationId, null),
});

const messageDetail = (message: IGraphMessage) => ({
  ...messageSummary(message),
  bcc: addressesOf(message.bccRecipients),
  body: {
    contentType: orDefault(message.body?.contentType, "text"),
    content: orDefault(message.body?.content, "").slice(0, 100_000),
  },
  internetMessageId: orDefault(message.internetMessageId, null),
});

const messageFields = (input: {
  subject?: string;
  body?: string;
  htmlBody?: string;
  to?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
}) => {
  const fields: Record<string, unknown> = {};
  if (input.subject !== undefined) fields.subject = input.subject;
  const content = input.htmlBody ?? input.body;
  if (content !== undefined) {
    fields.body = {
      contentType: input.htmlBody ? "HTML" : "Text",
      content,
    };
  }
  const recipients: Array<[string, string | string[] | undefined]> = [
    ["toRecipients", input.to],
    ["ccRecipients", input.cc],
    ["bccRecipients", input.bcc],
  ];
  for (const [key, value] of recipients) {
    if (value !== undefined) fields[key] = recipientList(value);
  }
  return fields;
};

const listMessagesQuery = (input: { search?: string; top?: number }) => ({
  $select: SELECT_FIELDS,
  $top: input.top ?? 20,
  ...(input.search
    ? { $search: `"${input.search.replaceAll('"', '\\"')}"` }
    : { $orderby: "receivedDateTime desc" }),
});

export const listMicrosoftMessages = async (
  options: IMicrosoftApiOptions,
  input: { folder?: string; search?: string; top?: number },
) => {
  const folder = input.folder?.trim() || "inbox";
  const path = microsoftGraphUrl(
    `/me/mailFolders/${encodeURIComponent(folder)}/messages`,
    listMessagesQuery(input),
  );
  const data = await microsoftJson<{ value?: IGraphMessage[] }>(
    options,
    "GET",
    path,
  );
  return { messages: (data?.value ?? []).map(messageSummary) };
};

export const getMicrosoftMessage = async (
  options: IMicrosoftApiOptions,
  messageId: string,
) => {
  const message = await microsoftJson<IGraphMessage>(
    options,
    "GET",
    microsoftGraphUrl(`/me/messages/${encodeURIComponent(messageId)}`, {
      $select: SELECT_FULL,
    }),
  );
  return { message: messageDetail(message ?? {}) };
};

export const sendMicrosoftMail = async (
  options: IMicrosoftApiOptions,
  input: {
    to: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
    subject: string;
    body: string;
    htmlBody?: string;
  },
) => {
  await microsoftJson<void>(options, "POST", "/me/sendMail", {
    message: messageFields(input),
    saveToSentItems: true,
  });
  return { sent: true };
};

export const listMicrosoftDrafts = async (
  options: IMicrosoftApiOptions,
  input: { top?: number },
) => {
  const path = microsoftGraphUrl("/me/mailFolders/drafts/messages", {
    $select: SELECT_FIELDS,
    $top: input.top ?? 20,
    $orderby: "lastModifiedDateTime desc",
  });
  const data = await microsoftJson<{ value?: IGraphMessage[] }>(
    options,
    "GET",
    path,
  );
  return { drafts: (data?.value ?? []).map(messageSummary) };
};

export const getMicrosoftDraft = async (
  options: IMicrosoftApiOptions,
  draftId: string,
) => {
  const draft = await microsoftJson<IGraphMessage>(
    options,
    "GET",
    microsoftGraphUrl(`/me/messages/${encodeURIComponent(draftId)}`, {
      $select: SELECT_FULL,
    }),
  );
  return { draft: messageDetail(draft ?? {}) };
};

export const createMicrosoftDraft = async (
  options: IMicrosoftApiOptions,
  input: {
    to: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
    subject: string;
    body: string;
    htmlBody?: string;
  },
) => {
  const draft = await microsoftJson<IGraphMessage>(
    options,
    "POST",
    "/me/messages",
    messageFields(input),
  );
  return { draft: messageDetail(draft ?? {}) };
};

export const updateMicrosoftDraft = async (
  options: IMicrosoftApiOptions,
  draftId: string,
  input: {
    subject?: string;
    body?: string;
    htmlBody?: string;
    to?: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
  },
) => {
  const fields = messageFields(input);
  if (Object.keys(fields).length === 0) {
    throw new Error("Provide at least one draft field to update");
  }
  const draft = await microsoftJson<IGraphMessage>(
    options,
    "PATCH",
    `/me/messages/${encodeURIComponent(draftId)}`,
    fields,
  );
  return { draft: messageDetail(draft ?? {}) };
};

export const deleteMicrosoftDraft = async (
  options: IMicrosoftApiOptions,
  draftId: string,
) => {
  await microsoftJson<void>(
    options,
    "DELETE",
    `/me/messages/${encodeURIComponent(draftId)}`,
  );
  return { deleted: true, id: draftId };
};

export const sendMicrosoftDraft = async (
  options: IMicrosoftApiOptions,
  draftId: string,
) => {
  await microsoftJson<void>(
    options,
    "POST",
    `/me/messages/${encodeURIComponent(draftId)}/send`,
  );
  return { sent: true, id: draftId };
};

const emailList = z.union([
  z.string().email(),
  z.array(z.string().email()).min(1).max(50),
]);

const draftContentSchema = z.object({
  to: emailList,
  cc: emailList.optional(),
  bcc: emailList.optional(),
  subject: z.string().max(998).default(""),
  body: z.string().min(1).max(2_000_000),
  htmlBody: z.string().min(1).max(2_000_000).optional(),
});

const updateDraftSchema = z.object({
  draftId: z.string().trim().min(1),
  to: emailList.optional(),
  cc: emailList.optional(),
  bcc: emailList.optional(),
  subject: z.string().max(998).optional(),
  body: z.string().min(1).max(2_000_000).optional(),
  htmlBody: z.string().min(1).max(2_000_000).optional(),
});

export const microsoftMailTools: IMicrosoftToolDefinition[] = [
  defineMicrosoftTool({
    name: "microsoft_mail_list",
    title: "List Outlook messages",
    description:
      "List recent messages from the connected Microsoft mailbox (default inbox) with sender, recipients, subject, date, read state, and preview. Supports folder and $search-style search text.",
    replay: "safe",
    service: "mail",
    inputSchema: z.object({
      folder: z.string().trim().min(1).max(200).optional(),
      search: z.string().trim().min(1).max(500).optional(),
      top: z.number().int().min(1).max(50).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options => listMicrosoftMessages(options, input)),
  }),
  defineMicrosoftTool({
    name: "microsoft_mail_get",
    title: "Read Outlook message",
    description: "Read one message from the connected Microsoft mailbox by id.",
    replay: "safe",
    service: "mail",
    inputSchema: z.object({ messageId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        getMicrosoftMessage(options, input.messageId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_mail_send",
    title: "Send Outlook email",
    description:
      "Send an email from the connected Microsoft account. Supports plain text or HTML body and cc/bcc. Sends require approval.",
    replay: "unsafe",
    service: "mail",
    inputSchema: draftContentSchema,
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options => sendMicrosoftMail(options, input)),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_list",
    title: "List Outlook drafts",
    description: "List drafts in the connected Microsoft mailbox.",
    replay: "safe",
    service: "mail",
    inputSchema: z.object({
      top: z.number().int().min(1).max(50).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options => listMicrosoftDrafts(options, input)),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_get",
    title: "Read Outlook draft",
    description: "Read one draft by id from the connected Microsoft mailbox.",
    replay: "safe",
    service: "mail",
    inputSchema: z.object({ draftId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        getMicrosoftDraft(options, input.draftId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_create",
    title: "Create Outlook draft",
    description:
      "Create a new email draft in the connected Microsoft mailbox. Does not send.",
    replay: "unsafe",
    service: "mail",
    inputSchema: draftContentSchema,
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options => createMicrosoftDraft(options, input)),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_update",
    title: "Update Outlook draft",
    description:
      "Update fields on an existing email draft in the connected Microsoft mailbox. Only provided fields change; does not send.",
    replay: "unsafe",
    service: "mail",
    inputSchema: updateDraftSchema,
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        updateMicrosoftDraft(options, input.draftId, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_delete",
    title: "Delete Outlook draft",
    description:
      "Delete an email draft from the connected Microsoft mailbox. Destructive.",
    replay: "unsafe",
    service: "mail",
    inputSchema: z.object({ draftId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        deleteMicrosoftDraft(options, input.draftId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drafts_send",
    title: "Send Outlook draft",
    description:
      "Send an existing draft from the connected Microsoft mailbox. External action; requires approval.",
    replay: "unsafe",
    service: "mail",
    inputSchema: z.object({ draftId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        sendMicrosoftDraft(options, input.draftId),
      ),
  }),
];
