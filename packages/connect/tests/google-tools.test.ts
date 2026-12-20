import assert from "node:assert/strict";
import { test } from "vitest";
import {
  GOOGLE_REQUESTED_SCOPES,
  type IGoogleCalendarRecord,
  type IGoogleToolContext,
  type IGoogleToolDefinition,
  googleTools,
} from "../src";
import { jsonResponse, mockFetch, textResponse } from "./helpers";

const findTool = (name: string): IGoogleToolDefinition => {
  const tool = googleTools.find(item => item.name === name);
  assert.ok(tool, `missing tool ${name}`);
  return tool;
};

const makeContext = (
  fetchImpl: typeof fetch,
  records: IGoogleCalendarRecord[] = [],
) => {
  const remembered: IGoogleCalendarRecord[] = [];
  const forgotten: string[] = [];
  const ctx: IGoogleToolContext = {
    accountId: "acc-1",
    getAccessToken: async () => "access-token",
    fetchImpl,
    calendarStore: {
      list: async () => records,
      remember: async (_accountId, record) => {
        remembered.push(record);
      },
      forget: async (_accountId, calendarId) => {
        forgotten.push(calendarId);
      },
    },
    describeConnection: async () => ({
      configured: true,
      connected: true,
      googleEmail: "user@example.com",
      scopes: [...GOOGLE_REQUESTED_SCOPES],
      needsReconnect: false,
      lastError: null,
      connectedAt: 1000,
    }),
  };
  return { ctx, remembered, forgotten };
};

test("google_connection_status reports capabilities and limits", async () => {
  const { fetchImpl } = mockFetch(() => jsonResponse({}));
  const { ctx } = makeContext(fetchImpl);
  const result = (await findTool("google_connection_status").execute(
    ctx,
    {},
  )) as {
    connected: boolean;
    capabilities: { docs: boolean; contacts?: boolean };
    limitations: string[];
  };
  assert.equal(result.connected, true);
  assert.equal(result.capabilities.docs, true);
  assert.ok(result.limitations.length > 0);
});

test("gmail label tools call Gmail labels endpoints", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.method === "GET") {
      return jsonResponse({ labels: [{ id: "Label_1", name: "Work" }] });
    }
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    return jsonResponse({ id: "Label_1", name: "Updated" });
  });
  const { ctx } = makeContext(fetchImpl);
  const listed = (await findTool("gmail_labels_list").execute(ctx, {})) as {
    labels: Array<{ name: string }>;
  };
  assert.equal(listed.labels[0]?.name, "Work");
  await findTool("gmail_labels_create").execute(ctx, { name: "New" });
  await findTool("gmail_labels_update").execute(ctx, {
    labelId: "Label_1",
    name: "Updated",
  });
  await findTool("gmail_labels_delete").execute(ctx, { labelId: "Label_1" });
  assert.equal(
    calls[0]?.url,
    "https://gmail.googleapis.com/gmail/v1/users/me/labels",
  );
  assert.equal(calls[1]?.method, "POST");
  assert.equal(calls[2]?.method, "PATCH");
  assert.equal(calls[3]?.method, "DELETE");
});

test("calendar tools track app calendars and create Meet events", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (
      new URL(request.url).pathname === "/calendar/v3/calendars" &&
      request.method === "POST"
    ) {
      return jsonResponse({
        id: "app-cal@group.calendar.google.com",
        summary: "Ops",
        timeZone: "UTC",
      });
    }
    return jsonResponse({
      id: "ev-1",
      summary: "Standup",
      start: { dateTime: "2026-12-20T10:00:00.000Z" },
      conferenceData: {
        entryPoints: [
          {
            entryPointType: "video",
            uri: "https://meet.google.com/abc-defg-hij",
          },
        ],
      },
    });
  });
  const { ctx, remembered } = makeContext(fetchImpl);
  const created = (await findTool("google_calendar_create").execute(ctx, {
    summary: "Ops",
    timeZone: "UTC",
  })) as { calendar: IGoogleCalendarRecord };
  assert.equal(remembered[0]?.calendarId, created.calendar.calendarId);
  const event = (await findTool("google_calendar_event_create").execute(ctx, {
    calendarId: created.calendar.calendarId,
    summary: "Standup",
    start: "2026-12-20T10:00:00Z",
    end: "2026-12-20T10:30:00Z",
    createMeetLink: true,
  })) as { event: { meetLink: string } };
  assert.equal(event.event.meetLink, "https://meet.google.com/abc-defg-hij");
  const eventCall = calls[1];
  assert.ok(eventCall?.url.includes("conferenceDataVersion=1"));
  assert.ok(eventCall?.body.includes('"conferenceData"'));
});

test("calendar tools require a tracked or explicit calendar", async () => {
  const { fetchImpl } = mockFetch(() => jsonResponse({}));
  const { ctx } = makeContext(fetchImpl);
  await assert.rejects(() =>
    findTool("google_calendar_events_list").execute(ctx, {}),
  );
});

test("drive tools list, export, create and delete files", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.includes("/export")) {
      return textResponse("doc text", "text/plain");
    }
    if (request.url.includes("/upload/")) {
      return jsonResponse({
        id: "f-2",
        name: "notes.txt",
        mimeType: "text/plain",
      });
    }
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    if (request.method === "POST") {
      return jsonResponse({
        id: "f-3",
        name: "Folder",
        mimeType: "application/vnd.google-apps.folder",
      });
    }
    return jsonResponse({ files: [{ id: "f-1", name: "notes.txt" }] });
  });
  const { ctx } = makeContext(fetchImpl);
  const listed = (await findTool("google_drive_list_files").execute(ctx, {
    q: "trashed = false",
    mimeType: "text/plain",
  })) as { files: Array<{ id: string }> };
  assert.equal(listed.files[0]?.id, "f-1");
  assert.ok(calls[0]?.url.includes("mimeType"));
  const exported = (await findTool("google_drive_export_file").execute(ctx, {
    fileId: "f-1",
  })) as { content: string };
  assert.equal(exported.content, "doc text");
  await findTool("google_drive_create_file").execute(ctx, {
    name: "notes.txt",
    content: "hello",
  });
  await findTool("google_drive_create_file").execute(ctx, {
    name: "Folder",
    mimeType: "application/vnd.google-apps.folder",
  });
  await findTool("google_drive_delete_file").execute(ctx, { fileId: "f-1" });
  assert.ok(calls.some(call => call.url.includes("/upload/drive/v3/files")));
  assert.ok(calls.some(call => call.url.includes("/drive/v3/files/f-1")));
});
