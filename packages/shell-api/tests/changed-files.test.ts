import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { EntryRecord } from "@earendil-works/pi-durable";
import { zToolPart } from "../src/contracts";
import { partsFrom } from "../src/thread/pi-parts";

const toolEntries = (details: unknown) =>
  [
    {
      id: 1,
      model: [
        {
          role: "assistant",
          content: [
            {
              type: "toolCall",
              id: "call-1",
              name: "sandbox_write",
              arguments: { path: "notes.md", content: "hi" },
            },
          ],
        },
      ],
    },
    {
      id: 2,
      model: [
        {
          role: "toolResult",
          toolCallId: "call-1",
          toolName: "sandbox_write",
          content: [{ type: "text", text: "Wrote /workspace/notes.md" }],
          details,
          isError: false,
          timestamp: 2,
        },
      ],
    },
  ] as unknown as EntryRecord[];

const changedFile = {
  path: "notes.md",
  change: "modified",
  sandboxId: "sb-1",
  sandboxName: "Default",
};

describe("changed file metadata", () => {
  it("attaches changedFiles from sandbox tool details", () => {
    const parts = partsFrom(
      toolEntries({ changedFiles: [changedFile] }),
      undefined,
      0 as never,
    );
    const part = parts[0];
    assert.equal(part?.type, "tool");
    if (part?.type !== "tool") return;
    assert.deepEqual(part.changedFiles, [changedFile]);
    assert.equal(zToolPart.safeParse(part).success, true);
  });

  it("ignores malformed and missing changed file details", () => {
    const bad = partsFrom(
      toolEntries({
        changedFiles: [
          { path: "", change: "modified" },
          { path: "ok.md", change: "renamed" },
          { path: "deleted.md", change: "deleted" },
        ],
      }),
      undefined,
      0 as never,
    );
    const part = bad[0];
    assert.equal(part?.type === "tool" ? part.changedFiles?.length : -1, 1);
    const none = partsFrom(toolEntries({ ok: true }), undefined, 0 as never);
    assert.equal(
      none[0]?.type === "tool" ? none[0].changedFiles : "missing",
      undefined,
    );
  });
});
