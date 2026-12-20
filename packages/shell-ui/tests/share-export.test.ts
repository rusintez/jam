import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IThreadMessage,
  IThreadSummary,
} from "@uikit/shell-api/contracts";
import {
  buildThreadExportDocument,
  threadExportFileName,
  threadExportMarkdown,
  threadExportWordHtml,
} from "../src/shell/engine/share-export";
import { threadExportPdf } from "../src/shell/engine/share-pdf";

const thread: IThreadSummary = {
  id: "t1",
  workspaceId: "ws-1",
  projectId: "p1",
  kind: "thread",
  title: "Launch / Notes",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: 3,
  lastSummary: "Done",
  lastAuthorName: "Breezy",
  collaborators: [
    { userId: "u1", name: "Ada", picture: null },
    { userId: "u2", name: "Maya", picture: null },
  ],
  createdAt: 1,
};

const messages: IThreadMessage[] = [
  {
    id: "m2",
    threadId: "t1",
    seq: 2,
    authorKind: "agent",
    authorId: "agent",
    authorName: "Breezy",
    parts: [
      {
        type: "markdown",
        markdown:
          "## Result\n\n- **Done** with `x`\n- See [docs](https://example.com)",
      },
      {
        type: "artifact",
        id: "a1",
        kind: "site",
        title: "Preview",
        url: "https://preview.example.com/a1",
      },
    ],
    createdAt: 3,
  },
  {
    id: "m1",
    threadId: "t1",
    seq: 1,
    authorKind: "user",
    authorId: "u1",
    authorName: "Ada",
    parts: [{ type: "text", text: "Ship <this> & verify." }],
    createdAt: 2,
  },
];

const document = buildThreadExportDocument({
  thread,
  messages,
  workspaceName: "Acme",
  projectName: "Launch",
  exportedAt: 1_700_000_000_000,
});

describe("thread share export", () => {
  it("builds a chronological markdown transcript", () => {
    const markdown = threadExportMarkdown(document);
    assert.ok(markdown.startsWith("# Launch / Notes"));
    assert.ok(markdown.includes("- Workspace: Acme"));
    assert.ok(markdown.includes("- Project: Launch"));
    assert.ok(markdown.includes("- Participants: Ada, Maya"));
    assert.ok(markdown.indexOf("## Ada") < markdown.indexOf("## Breezy"));
    assert.ok(markdown.includes("Ship <this> & verify."));
    assert.ok(markdown.includes("**Artifact:** Preview"));
    assert.equal(threadExportFileName(document, "md"), "launch-notes.md");
  });

  it("renders escaped Word HTML with markdown structure", () => {
    const html = threadExportWordHtml(document);
    assert.ok(html.startsWith("<!doctype html>"));
    assert.ok(html.includes("<h1>Launch / Notes</h1>"));
    assert.ok(html.includes("Ship &lt;this&gt; &amp; verify."));
    assert.ok(html.includes("<strong>Done</strong>"));
    assert.ok(html.includes('<a href="https://example.com">docs</a>'));
    assert.equal(html.includes("<this>"), false);
  });

  it("generates a valid multipage-capable PDF byte stream", () => {
    const bytes = threadExportPdf(document);
    const pdf = new TextDecoder().decode(bytes);
    assert.ok(pdf.startsWith("%PDF-1.4"));
    assert.ok(pdf.includes("/Type /Catalog"));
    assert.ok(pdf.includes("/BaseFont /Helvetica"));
    assert.ok(pdf.includes("Launch / Notes"));
    assert.ok(pdf.includes("Ada | 1970-01-01"));
    assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  });
});
