import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IChangedFile,
  IMessagePart,
  IThreadMessage,
  IThreadSnapshot,
} from "@uikit/shell-api/contracts";
import {
  buildChangedFileTree,
  changedFilesByRun,
} from "../src/shell/engine/changed-files";

const messageOf = (
  runId: string,
  parts: IThreadMessage["parts"],
  createdAt: number,
): IThreadMessage => ({
  id: `m-${runId}-${createdAt}`,
  threadId: "t1",
  seq: 1,
  authorKind: "agent",
  authorId: "agent",
  authorName: "Astra",
  parts,
  runId,
  createdAt,
});

const toolPart = (callId: string, files: IChangedFile[]): IMessagePart => ({
  type: "tool",
  callId,
  name: "sandbox_write",
  status: "done",
  changedFiles: files,
});

const snapshotOf = (messages: IThreadMessage[]): IThreadSnapshot => ({
  thread: {
    id: "t1",
    workspaceId: "w1",
    projectId: null,
    kind: "thread",
    title: "Thread",
    readOnly: false,
    createdBy: "u1",
    lastMessageAt: null,
    lastSummary: null,
    lastAuthorName: null,
    collaborators: [],
    createdAt: 1,
  },
  seq: 1,
  messages,
  runs: [],
  resourceLinks: [],
  presence: [],
});

const file = (
  path: string,
  change: IChangedFile["change"] = "modified",
): IChangedFile => ({ path, change, sandboxId: "sb" });

describe("changed files grouping", () => {
  it("groups by run and keeps latest state per path", () => {
    const snapshot = snapshotOf([
      messageOf(
        "r1",
        [toolPart("c1", [file("src/app.ts"), file("src/old.ts")])],
        10,
      ),
      messageOf("r1", [toolPart("c2", [file("src/old.ts", "deleted")])], 20),
      messageOf("r2", [toolPart("c3", [file("README.md")])], 30),
      messageOf("r3", [{ type: "markdown", markdown: "no files" }], 40),
    ]);
    const groups = changedFilesByRun(snapshot);
    assert.deepEqual(
      groups.map(group => ({
        runId: group.runId,
        files: group.files.map(item => `${item.path}:${item.change}`),
      })),
      [
        { runId: "r2", files: ["README.md:modified"] },
        {
          runId: "r1",
          files: ["src/app.ts:modified", "src/old.ts:deleted"],
        },
      ],
    );
  });
});

describe("changed file tree", () => {
  it("builds a sorted folder tree", () => {
    const tree = buildChangedFileTree([
      file("README.md"),
      file("src/ui/Button.tsx"),
      file("src/app.ts", "created"),
    ]);
    assert.deepEqual(
      tree.map(node => node.name),
      ["src", "README.md"],
    );
    const src = tree[0];
    assert.equal(src?.kind, "directory");
    assert.deepEqual(
      src?.children.map(node => node.name),
      ["ui", "app.ts"],
    );
    assert.equal(src?.children[0]?.children[0]?.file?.change, "modified");
  });
});
