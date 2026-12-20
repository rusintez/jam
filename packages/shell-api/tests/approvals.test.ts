import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadRun } from "../src/contracts";
import {
  approvalArgsKey,
  approvalArgsPreview,
  approvalIdFor,
  approvalPartOf,
  approvalPolicyFor,
  isReadOnlyTool,
  mergeApprovalPartsIntoRuns,
  type IApprovalRecord,
} from "../src/thread/approvals";

const record = (patch: Partial<IApprovalRecord> = {}): IApprovalRecord => ({
  approvalId: "apr-1",
  runId: "r1",
  taskId: "task-1",
  signalKey: "key-1",
  toolName: "delete_project",
  risk: "destructive",
  title: "Delete project",
  description: "Deletes the project.",
  argsPreview: "{}",
  status: "pending",
  createdAt: 10,
  expiresAt: 20,
  decidedBy: null,
  decidedAt: null,
  reason: null,
  ...patch,
});

const run = (): IThreadRun => ({
  id: "r1",
  threadId: "t1",
  status: "running",
  startedAt: 1,
  finishedAt: null,
  error: null,
  parts: [],
});

describe("approval policy", () => {
  it("gates destructive and external tools only", () => {
    assert.equal(approvalPolicyFor("archive_project")?.risk, "destructive");
    assert.equal(approvalPolicyFor("expose_port")?.risk, "external");
    assert.equal(approvalPolicyFor("create_project"), null);
    assert.equal(approvalPolicyFor("sandbox_exec"), null);
    assert.equal(isReadOnlyTool("list_threads"), true);
    assert.equal(isReadOnlyTool("propose_plan"), false);
    assert.equal(isReadOnlyTool("publish_artifact"), false);
  });

  it("gates writes and shell commands under the all-mutations policy", () => {
    assert.equal(approvalPolicyFor("sandbox_exec", "all")?.risk, "write");
    assert.equal(approvalPolicyFor("create_project", "all")?.risk, "write");
    assert.equal(approvalPolicyFor("list_threads", "all"), null);
    assert.equal(
      approvalPolicyFor("archive_project", "all")?.risk,
      "destructive",
    );
  });
});

describe("approval keys and previews", () => {
  it("derives stable keys independent of argument key order", async () => {
    const first = await approvalArgsKey("archive_project", {
      projectId: "p1",
      workspaceId: "w1",
    });
    const second = await approvalArgsKey("archive_project", {
      workspaceId: "w1",
      projectId: "p1",
    });
    assert.equal(first, second);
    assert.match(await approvalIdFor("task-1", first), /^apr-[a-f0-9]{24}$/);
    assert.notEqual(
      await approvalIdFor("task-1", first),
      await approvalIdFor("task-2", first),
    );
  });

  it("redacts sensitive fields from previews", () => {
    const preview = approvalArgsPreview({
      workspaceId: "w1",
      apiKey: "super-secret",
      nested: { token: "hidden" },
    });
    assert.match(preview, /\[redacted\]/);
    assert.equal(preview.includes("super-secret"), false);
    assert.equal(preview.includes("hidden"), false);
  });
});

describe("approval snapshots", () => {
  it("maps records to approval parts and merges into runs", () => {
    const approved = record({
      status: "approved",
      decidedBy: "Alice",
      decidedAt: 30,
    });
    assert.equal(approvalPartOf(approved).status, "approved");
    const merged = mergeApprovalPartsIntoRuns([run()], [approved]);
    const parts = merged[0]!.parts.filter(
      part => part.type === "approval_request",
    );
    assert.equal(parts.length, 1);
    assert.equal(parts[0]?.status, "approved");
    assert.equal(parts[0]?.decidedBy, "Alice");
    assert.equal(
      mergeApprovalPartsIntoRuns(merged, [approved])[0]?.parts.length,
      1,
    );
  });
});
