import assert from "node:assert/strict";
import { test } from "vitest";
import {
  GOOGLE_REQUESTED_SCOPES,
  type IGoogleToolContext,
  type IGoogleToolDefinition,
  googleTools,
} from "../src";
import { jsonResponse, mockFetch } from "./helpers";

const findTool = (name: string): IGoogleToolDefinition => {
  const tool = googleTools.find(item => item.name === name);
  assert.ok(tool, `missing tool ${name}`);
  return tool;
};

const makeContext = (fetchImpl: typeof fetch): IGoogleToolContext => ({
  accountId: "acc-1",
  getAccessToken: async () => "access-token",
  fetchImpl,
  calendarStore: {
    list: async () => [],
    remember: async () => undefined,
    forget: async () => undefined,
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
});

test("docs create inserts initial text", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.endsWith("/v1/documents")) {
      return jsonResponse({ documentId: "doc-1", title: "Plan" });
    }
    return jsonResponse({ replies: [{}] });
  });
  const ctx = makeContext(fetchImpl);
  const created = (await findTool("google_docs_create").execute(ctx, {
    title: "Plan",
    initialText: "Body",
  })) as { documentId: string };
  assert.equal(created.documentId, "doc-1");
  assert.equal(calls.length, 2);
  assert.ok(calls[1]?.url.includes(":batchUpdate"));
});

test("docs read extracts paragraph and table text", async () => {
  const { fetchImpl } = mockFetch(() =>
    jsonResponse({
      documentId: "doc-1",
      title: "Plan",
      revisionId: "r1",
      body: {
        content: [
          { paragraph: { elements: [{ textRun: { content: "Hello " } }] } },
          {
            table: {
              tableRows: [
                {
                  tableCells: [
                    {
                      content: [
                        {
                          paragraph: {
                            elements: [{ textRun: { content: "Cell" } }],
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
    }),
  );
  const ctx = makeContext(fetchImpl);
  const read = (await findTool("google_docs_read").execute(ctx, {
    documentId: "doc-1",
  })) as { text: string };
  assert.ok(read.text.includes("Hello"));
  assert.ok(read.text.includes("Cell"));
});

const sheetsFetch = () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.url.includes("/values/") && request.method === "GET") {
      return jsonResponse({ range: "Sheet1!A1:B1", values: [["a", "b"]] });
    }
    if (request.url.includes(":append")) {
      return jsonResponse({
        updates: { updatedRange: "Sheet1!A2:B2", updatedCells: 2 },
      });
    }
    if (request.url.includes(":batchUpdate")) {
      return jsonResponse({ replies: [{ ok: true }] });
    }
    if (request.method === "PUT") {
      return jsonResponse({ range: "Sheet1!A1:B1", values: [["x", "y"]] });
    }
    if (request.method === "POST" && request.url.endsWith("/v4/spreadsheets")) {
      return jsonResponse({
        spreadsheetId: "sheet-1",
        spreadsheetUrl: "https://docs.google.com/spreadsheets/d/sheet-1/edit",
        properties: { title: "Budget" },
        sheets: [{ properties: { sheetId: 0, title: "Sheet1" } }],
      });
    }
    return jsonResponse({
      spreadsheetId: "sheet-1",
      properties: { title: "Budget", locale: "en_US" },
      sheets: [
        {
          properties: {
            sheetId: 0,
            title: "Sheet1",
            gridProperties: { rowCount: 10 },
          },
        },
      ],
    });
  });
  return { fetchImpl, calls };
};

test("sheets read tools return metadata and values", async () => {
  const { fetchImpl } = sheetsFetch();
  const ctx = makeContext(fetchImpl);
  const meta = (await findTool("google_sheets_read").execute(ctx, {
    spreadsheetId: "sheet-1",
  })) as { title: string };
  assert.equal(meta.title, "Budget");
  const values = (await findTool("google_sheets_read").execute(ctx, {
    spreadsheetId: "sheet-1",
    range: "Sheet1!A1:B1",
  })) as { values: unknown[][] };
  assert.deepEqual(values.values, [["a", "b"]]);
});

test("sheets write tools clean values and call endpoints", async () => {
  const { fetchImpl, calls } = sheetsFetch();
  const ctx = makeContext(fetchImpl);
  await findTool("google_sheets_write").execute(ctx, {
    spreadsheetId: "sheet-1",
    range: "Sheet1!A1:B1",
    values: [[1, null]],
  });
  const writeCall = calls.find(call => call.method === "PUT");
  assert.ok(writeCall?.body.includes('[1,""]'));
  await findTool("google_sheets_append").execute(ctx, {
    spreadsheetId: "sheet-1",
    range: "Sheet1!A1",
    values: [["c"]],
  });
  await findTool("google_sheets_create").execute(ctx, { title: "Budget" });
  await findTool("google_sheets_batch_update").execute(ctx, {
    spreadsheetId: "sheet-1",
    requests: [{ addSheet: { properties: { title: "New" } } }],
  });
  assert.ok(calls.some(call => call.url.includes(":append")));
  assert.ok(calls.some(call => call.url.includes(":batchUpdate")));
});

test("slides tools read, create and batch update", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (
      request.method === "POST" &&
      request.url.endsWith("/v1/presentations")
    ) {
      return jsonResponse({ presentationId: "pres-1", title: "Deck" });
    }
    if (request.url.includes(":batchUpdate"))
      return jsonResponse({ replies: [{}] });
    return jsonResponse({
      presentationId: "pres-1",
      title: "Deck",
      slides: [
        {
          objectId: "slide-1",
          pageElements: [
            {
              shape: {
                text: { textElements: [{ textRun: { content: "Title" } }] },
              },
            },
          ],
        },
      ],
    });
  });
  const ctx = makeContext(fetchImpl);
  const created = (await findTool("google_slides_create").execute(ctx, {
    title: "Deck",
  })) as { presentationId: string };
  assert.equal(created.presentationId, "pres-1");
  const read = (await findTool("google_slides_read").execute(ctx, {
    presentationId: "pres-1",
  })) as { slides: Array<{ text: string }> };
  assert.equal(read.slides[0]?.text, "Title");
  await findTool("google_slides_batch_update").execute(ctx, {
    presentationId: "pres-1",
    requests: [{ createSlide: {} }],
  });
  assert.ok(calls.some(call => call.url.includes(":batchUpdate")));
});

test("meet tools normalize codes and update space config mask", async () => {
  const { fetchImpl, calls } = mockFetch(request => {
    if (request.method === "PATCH") {
      return jsonResponse({
        name: "spaces/abc-defg-hij",
        meetingUri: "https://meet.google.com/abc-defg-hij",
        config: { accessType: "OPEN" },
      });
    }
    return jsonResponse({
      name: "spaces/abc-defg-hij",
      meetingCode: "abc-defg-hij",
      meetingUri: "https://meet.google.com/abc-defg-hij",
    });
  });
  const ctx = makeContext(fetchImpl);
  const space = (await findTool("google_meet_get_space").execute(ctx, {
    space: "https://meet.google.com/abc-defg-hij?authuser=0",
  })) as { space: { meetingCode: string } };
  assert.equal(space.space.meetingCode, "abc-defg-hij");
  assert.ok(calls[0]?.url.endsWith("/v2/spaces/abc-defg-hij"));
  const updated = (await findTool("google_meet_update_space").execute(ctx, {
    space: "abc-defg-hij",
    config: { accessType: "OPEN", moderation: "ON" },
  })) as { space: { config: { accessType: string } } };
  assert.equal(updated.space.config.accessType, "OPEN");
  assert.ok(
    calls[1]?.url.includes("updateMask=config.accessType%2Cconfig.moderation"),
  );
});
