import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  zClientFrame,
  zMessagePart,
  zMeResponse,
  zThreadEvent,
  zThreadMessage,
  zThreadMessagePage,
  zWorkspaceHome,
} from "../src/contracts";

const message = {
  id: "m1",
  threadId: "t1",
  seq: 1,
  authorKind: "user",
  authorId: "u1",
  authorName: "Ada",
  parts: [{ type: "text", text: "Hello" }],
  createdAt: 100,
};

describe("message contracts", () => {
  it("validates message parts", () => {
    assert.equal(
      zMessagePart.safeParse({ type: "text", text: "hi" }).success,
      true,
    );
    assert.equal(
      zMessagePart.safeParse({
        type: "tool",
        callId: "c",
        name: "x",
        status: "running",
      }).success,
      true,
    );
    assert.equal(
      zMessagePart.safeParse({ type: "progress", text: "x", percent: 140 })
        .success,
      false,
    );
    assert.equal(
      zMessagePart.safeParse({
        type: "system",
        text: "Alice joined this thread",
        event: "member.joined",
      }).success,
      true,
    );
  });
});

describe("thread message contracts", () => {
  it("validates thread messages", () => {
    assert.equal(zThreadMessage.safeParse(message).success, true);
    assert.equal(
      zThreadMessage.safeParse({ ...message, seq: -1 }).success,
      false,
    );
    assert.equal(
      zThreadMessage.safeParse({
        ...message,
        authorKind: "system",
        authorId: null,
        authorName: "",
        parts: [{ type: "system", text: "Alice joined this thread" }],
      }).success,
      true,
    );
    assert.equal(
      zThreadMessagePage.safeParse({
        messages: [message],
        nextBefore: 1,
      }).success,
      true,
    );
  });
});

describe("tenancy contracts", () => {
  it("validates principal me response", () => {
    assert.equal(
      zMeResponse.safeParse({
        user: { id: "u1", email: "a@b.co", name: "Ada" },
        account: { id: "a1", name: "Acme", plan: "free", seatLimit: 2 },
        isPrincipal: true,
        workspaces: [
          {
            id: "w1",
            accountId: "a1",
            name: "General",
            slug: "general",
            role: "principal",
          },
        ],
        capabilities: {
          principal: true,
          cos: true,
          library: true,
          manageWorkspace: true,
          createThread: true,
          inviteToThread: true,
          linkResources: true,
        },
      }).success,
      true,
    );
  });

  it("validates workspace home", () => {
    assert.equal(
      zWorkspaceHome.safeParse({
        workspace: {
          id: "w1",
          accountId: "a1",
          name: "General",
          slug: "general",
        },
        role: "member",
        cosThreadId: null,
        projects: [],
        threads: [],
        inbox: [],
        sandboxes: [],
      }).success,
      true,
    );
  });
});

describe("transport contracts", () => {
  it("validates client frames", () => {
    assert.equal(
      zClientFrame.safeParse({ type: "subscribe", after: 0 }).success,
      true,
    );
    assert.equal(
      zClientFrame.safeParse({
        type: "resolve_approval",
        approvalId: "a",
        decision: "approved",
      }).success,
      true,
    );
  });

  it("validates thread events", () => {
    assert.equal(
      zThreadEvent.safeParse({ seq: 2, type: "message.created", message })
        .success,
      true,
    );
    assert.equal(
      zThreadEvent.safeParse({
        seq: 2,
        type: "run.thought",
        runId: "r1",
        part: { type: "thought", text: "thinking", status: "streaming" },
      }).success,
      true,
    );
  });
});
