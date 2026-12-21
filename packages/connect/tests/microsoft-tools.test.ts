import assert from "node:assert/strict";
import { test } from "vitest";
import {
  MICROSOFT_REQUESTED_SCOPES,
  WORD_DOCX_MIME_TYPE,
  buildDocx,
  extractDocxText,
  microsoftTools,
  type IMicrosoftToolContext,
  type IMicrosoftToolDefinition,
} from "../src";
import { jsonResponse, mockFetch } from "./helpers";

const findTool = (name: string): IMicrosoftToolDefinition => {
  const tool = microsoftTools.find(item => item.name === name);
  assert.ok(tool, `missing tool ${name}`);
  return tool;
};

const makeContext = (fetchImpl: typeof fetch): IMicrosoftToolContext => ({
  accountId: "acc-1",
  getAccessToken: async () => "access-token",
  fetchImpl,
  describeConnection: async () => ({
    configured: true,
    connected: true,
    microsoftEmail: "user@example.com",
    scopes: [...MICROSOFT_REQUESTED_SCOPES],
    needsReconnect: false,
    lastError: null,
    connectedAt: 1000,
  }),
});

const inboxMessage = {
  id: "msg-1",
  subject: "Hello",
  from: { emailAddress: { address: "alice@example.com" } },
  toRecipients: [{ emailAddress: { address: "user@example.com" } }],
  receivedDateTime: "2026-12-20T10:00:00Z",
  bodyPreview: "Preview text",
  isRead: false,
};

test("microsoft_connection_status reports capabilities and limits", async () => {
  const { fetchImpl } = mockFetch(() => jsonResponse({}));
  const result = (await findTool("microsoft_connection_status").execute(
    makeContext(fetchImpl),
    {},
  )) as {
    connected: boolean;
    capabilities: { mailRead: boolean; docs: boolean };
    limitations: string[];
  };
  assert.equal(result.connected, true);
  assert.equal(result.capabilities.mailRead, true);
  assert.equal(result.capabilities.docs, true);
  assert.ok(result.limitations.length > 0);
});

test("Outlook mail list and get call Graph endpoints", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.includes("/mailFolders/inbox/messages")) {
      return jsonResponse({ value: [inboxMessage] });
    }
    return jsonResponse({
      id: "msg-1",
      subject: "Hello",
      body: { contentType: "text", content: "Full body" },
      toRecipients: [],
    });
  });
  const ctx = makeContext(fetchImpl);
  const listed = (await findTool("microsoft_mail_list").execute(ctx, {
    search: "from:alice",
    top: 5,
  })) as { messages: Array<{ subject: string; from: { address: string } }> };
  assert.equal(listed.messages[0]?.subject, "Hello");
  assert.equal(listed.messages[0]?.from.address, "alice@example.com");
  assert.ok(calls[0]?.url.includes("/me/mailFolders/inbox/messages"));
  assert.ok(calls[0]?.url.includes("%24search"));
  const message = (await findTool("microsoft_mail_get").execute(ctx, {
    messageId: "msg-1",
  })) as { message: { body: { content: string } } };
  assert.equal(message.message.body.content, "Full body");
});

test("Outlook send posts sendMail payload", async () => {
  const { fetchImpl, calls } = mockFetch(
    () => new Response(null, { status: 202 }),
  );
  const ctx = makeContext(fetchImpl);
  await findTool("microsoft_mail_send").execute(ctx, {
    to: "alice@example.com",
    cc: "bob@example.com",
    subject: "Hi",
    body: "Plain",
    htmlBody: "<p>HTML</p>",
  });
  const send = calls[0];
  assert.ok(send);
  assert.ok(send.url.includes("/me/sendMail"));
  assert.equal(send.method, "POST");
  const body = JSON.parse(send.body) as {
    saveToSentItems: boolean;
    message: {
      body: { contentType: string; content: string };
      toRecipients: Array<{ emailAddress: { address: string } }>;
      ccRecipients: Array<{ emailAddress: { address: string } }>;
    };
  };
  assert.equal(body.saveToSentItems, true);
  assert.equal(body.message.body.contentType, "HTML");
  assert.equal(
    body.message.toRecipients[0]?.emailAddress.address,
    "alice@example.com",
  );
  assert.equal(
    body.message.ccRecipients[0]?.emailAddress.address,
    "bob@example.com",
  );
});

test("Outlook drafts list, create, and delete call Graph endpoints", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    if (request.url.includes("/mailFolders/drafts/messages")) {
      return jsonResponse({
        value: [{ id: "draft-1", subject: "Draft", bodyPreview: "body" }],
      });
    }
    return jsonResponse({ id: "draft-2", subject: "Draft" });
  });
  const ctx = makeContext(fetchImpl);
  const listed = (await findTool("microsoft_drafts_list").execute(ctx, {
    top: 5,
  })) as { drafts: Array<{ id: string }> };
  assert.equal(listed.drafts[0]?.id, "draft-1");
  await findTool("microsoft_drafts_create").execute(ctx, {
    to: "alice@example.com",
    subject: "Draft",
    body: "Body",
  });
  await findTool("microsoft_drafts_delete").execute(ctx, {
    draftId: "draft-1",
  });
  assert.equal(calls[1]?.method, "POST");
  assert.equal(calls[2]?.method, "DELETE");
  assert.ok(calls[2]?.url.endsWith("/me/messages/draft-1"));
});

test("Outlook calendar list and events list call Graph endpoints", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.includes("/me/calendars?") && request.method === "GET") {
      return jsonResponse({
        value: [
          {
            id: "cal-1",
            name: "Work",
            isDefault: true,
            canEdit: true,
            canShare: false,
            isVisible: true,
          },
        ],
      });
    }
    return jsonResponse({
      value: [
        {
          id: "evt-1",
          subject: "Existing",
          start: { dateTime: "2026-12-22T10:00:00", timeZone: "UTC" },
          end: { dateTime: "2026-12-22T11:00:00", timeZone: "UTC" },
        },
      ],
    });
  });
  const ctx = makeContext(fetchImpl);
  const calendars = (await findTool("microsoft_calendar_list").execute(
    ctx,
    {},
  )) as { calendars: Array<{ name: string; isDefault: boolean }> };
  assert.equal(calendars.calendars[0]?.name, "Work");
  assert.equal(calendars.calendars[0]?.isDefault, true);
  const events = (await findTool("microsoft_calendar_events_list").execute(
    ctx,
    {
      startDateTime: "2026-12-22T00:00:00Z",
      endDateTime: "2026-12-23T00:00:00Z",
    },
  )) as { events: Array<{ subject: string }> };
  assert.equal(events.events[0]?.subject, "Existing");
  assert.ok(calls[1]?.url.includes("/me/calendarView"));
});

test("Outlook event create sends Teams fields and attendees", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      id: "evt-2",
      subject: "Planning",
      isOnlineMeeting: true,
      onlineMeeting: { joinUrl: "https://teams.microsoft.com/l/meetup-join/1" },
    }),
  );
  const ctx = makeContext(fetchImpl);
  const created = (await findTool("microsoft_calendar_event_create").execute(
    ctx,
    {
      subject: "Planning",
      start: { dateTime: "2026-12-22T10:00:00", timeZone: "UTC" },
      end: { dateTime: "2026-12-22T11:00:00", timeZone: "UTC" },
      attendees: ["alice@example.com"],
      createTeamsLink: true,
    },
  )) as { event: { onlineMeetingUrl: string | null } };
  assert.equal(
    created.event.onlineMeetingUrl,
    "https://teams.microsoft.com/l/meetup-join/1",
  );
  assert.equal(calls[0]?.method, "POST");
  assert.ok(calls[0]?.url.endsWith("/me/events"));
  const body = JSON.parse(calls[0]?.body ?? "{}") as {
    isOnlineMeeting: boolean;
    onlineMeetingProvider: string;
    attendees: Array<{ emailAddress: { address: string } }>;
  };
  assert.equal(body.isOnlineMeeting, true);
  assert.equal(body.onlineMeetingProvider, "teamsForBusiness");
  assert.equal(body.attendees[0]?.emailAddress.address, "alice@example.com");
});

test("OneDrive list and read docx use Graph endpoints", async () => {
  const docx = buildDocx("Hello from Word");
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.includes("/content")) {
      return new Response(Buffer.from(docx), {
        status: 200,
        headers: { "content-type": WORD_DOCX_MIME_TYPE },
      });
    }
    if (request.url.includes("/children")) {
      return jsonResponse({
        value: [
          {
            id: "folder-1",
            name: "Docs",
            folder: { childCount: 2 },
            size: 0,
          },
        ],
      });
    }
    return jsonResponse({
      id: "item-doc",
      name: "report.docx",
      size: docx.byteLength,
      file: { mimeType: WORD_DOCX_MIME_TYPE },
    });
  });
  const ctx = makeContext(fetchImpl);
  const listed = (await findTool("microsoft_drive_list").execute(ctx, {
    top: 10,
  })) as { items: Array<{ name: string; isFolder: boolean }> };
  assert.equal(listed.items[0]?.name, "Docs");
  assert.equal(listed.items[0]?.isFolder, true);
  const read = (await findTool("microsoft_drive_read_file").execute(ctx, {
    itemId: "item-doc",
  })) as { kind: string; text: string };
  assert.equal(read.kind, "docx");
  assert.equal(read.text, "Hello from Word");
  assert.ok(calls.some(call => call.url.includes("/me/drive/root/children")));
});

test("OneDrive create uploads docx bytes with Word content type", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      id: "item-new",
      name: "report.docx",
      file: { mimeType: WORD_DOCX_MIME_TYPE },
    }),
  );
  const ctx = makeContext(fetchImpl);
  const created = (await findTool("microsoft_drive_create_file").execute(ctx, {
    name: "report.docx",
    content: "New report",
    format: "docx",
  })) as { item: { name: string } };
  assert.equal(created.item.name, "report.docx");
  const upload = calls[0];
  assert.ok(upload);
  assert.equal(upload.method, "PUT");
  assert.ok(upload.url.includes("/me/drive/root:/report.docx:/content"));
  assert.equal(upload.headers.get("content-type"), WORD_DOCX_MIME_TYPE);
});

test("buildDocx and extractDocxText round-trip text and XML entities", () => {
  const text = extractDocxText(buildDocx("Line 1\nHello & <world>\n\nEnd"));
  assert.equal(text, "Line 1\nHello & <world>\n\nEnd");
});
