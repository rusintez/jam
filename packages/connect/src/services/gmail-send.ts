import { z } from "zod";
import {
  googleJson,
  googleUrl,
  withGoogleToken,
  type IGoogleApiOptions,
} from "../http";
import { defineGoogleTool } from "../types";
import { orDefault } from "../values";

const GMAIL_ORIGIN = "https://gmail.googleapis.com";

const encodeBase64 = (value: string) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const encodeBase64Url = (value: string) =>
  encodeBase64(value)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const encodeBody = (value: string) =>
  encodeBase64(value).replace(/(.{76})/g, "$1\r\n");

const encodeHeaderWord = (value: string) =>
  /^[\x20-\x7E]*$/.test(value) ? value : `=?UTF-8?B?${encodeBase64(value)}?=`;

const cleanHeaderValue = (value: string) =>
  value.replace(/[\r\n]+/g, " ").trim();

const headerLine = (name: string, value: string) =>
  `${name}: ${cleanHeaderValue(value)}`;

const addressList = (value: string | string[]) =>
  Array.isArray(value) ? value : [value];

export type IGmailSendInput = {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  body: string;
  htmlBody?: string;
  threadId?: string;
};

const buildRawMessage = (input: IGmailSendInput, from?: string | null) => {
  const headers = [
    ...(from ? [headerLine("From", from)] : []),
    headerLine("To", addressList(input.to).join(", ")),
    ...(input.cc ? [headerLine("Cc", addressList(input.cc).join(", "))] : []),
    ...(input.bcc
      ? [headerLine("Bcc", addressList(input.bcc).join(", "))]
      : []),
    headerLine("Subject", encodeHeaderWord(cleanHeaderValue(input.subject))),
    "MIME-Version: 1.0",
  ];
  if (input.htmlBody) {
    if (input.body) {
      const boundary = `breezy-${crypto.randomUUID().replaceAll("-", "")}`;
      headers.push(
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
      );
      return [
        ...headers,
        "",
        `--${boundary}`,
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        encodeBody(input.body),
        `--${boundary}`,
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        encodeBody(input.htmlBody),
        `--${boundary}--`,
      ].join("\r\n");
    }
    headers.push(
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
    );
    return [...headers, "", encodeBody(input.htmlBody)].join("\r\n");
  }
  headers.push(
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  );
  return [...headers, "", encodeBody(input.body)].join("\r\n");
};

export const sendGmailEmail = async (
  options: IGoogleApiOptions,
  input: IGmailSendInput,
  from?: string | null,
) => {
  const raw = encodeBase64Url(buildRawMessage(input, from));
  const data = await googleJson<{
    id?: string;
    threadId?: string;
    labelIds?: string[];
  }>(
    options,
    "POST",
    googleUrl(GMAIL_ORIGIN, "/gmail/v1/users/me/messages/send"),
    {
      raw,
      ...(input.threadId ? { threadId: input.threadId } : {}),
    },
  );
  return {
    sent: true,
    id: orDefault(data?.id, ""),
    threadId: orDefault(data?.threadId, null),
    labelIds: orDefault(data?.labelIds, []),
  };
};

const emailList = z.union([
  z.string().email(),
  z.array(z.string().email()).min(1).max(50),
]);

const sendSchema = z.object({
  to: emailList,
  cc: emailList.optional(),
  bcc: emailList.optional(),
  subject: z.string().max(998).default(""),
  body: z.string().min(1).max(2_000_000),
  htmlBody: z.string().min(1).max(2_000_000).optional(),
  threadId: z.string().trim().min(1).optional(),
});

export const gmailSendTool = defineGoogleTool({
  name: "gmail_send_email",
  title: "Send Gmail email",
  description:
    "Send an email from the connected Gmail account using the sensitive gmail.send scope. Supports plain text and optional HTML body, cc/bcc, and replying to an existing thread. This cannot read mail or create drafts, and sends require approval.",
  replay: "unsafe",
  service: "gmail",
  inputSchema: sendSchema,
  execute: async (ctx, input) => {
    const connection = await ctx.describeConnection();
    return withGoogleToken(ctx, options =>
      sendGmailEmail(options, input, connection.googleEmail),
    );
  },
});
