import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IThreadMessage,
  IThreadPlan,
  IThreadResourceLink,
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  followUpSuggestions,
  starterSuggestions,
} from "../src/shell/engine/suggestions";

type ISnapshotOverrides = Omit<Partial<IThreadSnapshot>, "thread"> & {
  thread?: Partial<IThreadSnapshot["thread"]>;
};

const snapshotOf = (overrides: ISnapshotOverrides = {}): IThreadSnapshot => ({
  thread: {
    id: "t1",
    workspaceId: "w1",
    projectId: null,
    kind: "thread",
    title: "New thread",
    readOnly: false,
    createdBy: "u1",
    lastMessageAt: null,
    lastSummary: null,
    lastAuthorName: null,
    collaborators: [],
    createdAt: 1,
    ...overrides.thread,
  },
  seq: 1,
  messages: overrides.messages ?? [],
  runs: overrides.runs ?? [],
  resourceLinks: overrides.resourceLinks ?? [],
  presence: [],
  plan: overrides.plan,
});

const homeOf = (overrides: Partial<IWorkspaceHome> = {}): IWorkspaceHome => ({
  workspace: {
    id: "w1",
    accountId: "a1",
    name: "Acme",
    slug: "acme",
  },
  role: "principal",
  cosThreadId: "cos1",
  projects: [],
  threads: [],
  inbox: [],
  sandboxes: [],
  resources: [],
  ...overrides,
});

const resourceLink: IThreadResourceLink = {
  threadId: "t1",
  resourceId: "r1",
  kind: "file",
  name: "Launch brief",
  access: { inspect: true, use: true, write: false },
  addedBy: "u1",
};

const project = {
  id: "p1",
  workspaceId: "w1",
  name: "Website",
  glyph: "folder" as const,
  color: "blue" as const,
  createdAt: 1,
};

const resource = {
  id: "r1",
  workspaceId: "w1",
  kind: "file" as const,
  name: "Brief",
  ownerUserId: "u1",
  createdAt: 1,
};

const inboxRow = {
  threadId: "t2",
  workspaceId: "w1",
  threadTitle: "Inbox item",
  readOnly: false,
  lastMessageAt: 1,
  lastSummary: "Update",
  lastAuthorName: "Bob",
};

const agentMessage = (markdown: string): IThreadMessage => ({
  id: "m1",
  threadId: "t1",
  seq: 1,
  authorKind: "agent",
  authorId: "agent",
  authorName: "Astra",
  parts: [{ type: "markdown", markdown }],
  createdAt: 1,
});

const activePlan: IThreadPlan = {
  id: "plan-1",
  threadId: "t1",
  steps: [{ id: "step-1", title: "One", status: "in_progress" }],
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

describe("regular thread starters", () => {
  it("prioritizes linked resources, project and title", () => {
    const snapshot = snapshotOf({
      thread: { projectId: "p1", title: "Launch checklist" },
      resourceLinks: [resourceLink],
    });
    assert.deepEqual(
      starterSuggestions(snapshot, homeOf({ projects: [project] })),
      ["Summarize Launch brief", "Use Launch brief?", "Plan Website"],
    );
  });

  it("falls back to workspace context", () => {
    assert.deepEqual(starterSuggestions(snapshotOf(), homeOf()), [
      "Summarize Acme",
      "Today's priorities?",
      "Plan my project",
    ]);
  });
});

describe("CoS starters", () => {
  it("uses inbox, project and resource context", () => {
    assert.deepEqual(
      starterSuggestions(
        snapshotOf({ thread: { kind: "cos" } }),
        homeOf({
          inbox: [inboxRow],
          projects: [project],
          resources: [resource],
        }),
      ),
      ["Triage 1 update", "Status on Website", "Review linked resources"],
    );
  });

  it("uses workspace context when empty", () => {
    assert.deepEqual(
      starterSuggestions(snapshotOf({ thread: { kind: "cos" } }), homeOf()),
      ["Today's priorities?", "Summarize account", "Plan my week"],
    );
  });
});

describe("thread follow-up gating", () => {
  it("returns fallbacks for regular threads and nothing for active runs or last user messages", () => {
    const message = agentMessage("All set");
    assert.deepEqual(followUpSuggestions(snapshotOf({ messages: [message] })), [
      "What's next?",
      "Draft follow-up",
      "Make a plan",
    ]);
    assert.deepEqual(
      followUpSuggestions(
        snapshotOf({
          thread: { kind: "cos" },
          messages: [message],
          runs: [
            {
              id: "r1",
              threadId: "t1",
              status: "running",
              startedAt: 1,
              parts: [],
            },
          ],
        }),
      ),
      [],
    );
    assert.deepEqual(
      followUpSuggestions(
        snapshotOf({
          thread: { kind: "cos" },
          messages: [{ ...message, authorKind: "user" }],
        }),
      ),
      [],
    );
  });
});

describe("thread follow-up context", () => {
  it("derives plan, project and list follow-ups", () => {
    const snapshot = snapshotOf({
      messages: [
        agentMessage("Website update:\n- Plan is ready\n- Inbox needs triage"),
      ],
      plan: activePlan,
    });
    assert.deepEqual(
      followUpSuggestions(snapshot, homeOf({ projects: [project] })),
      ["Current blockers?", "Start Website plan", "Next steps for Website"],
    );
  });

  it("uses inbox context and generic fallbacks", () => {
    const snapshot = snapshotOf({
      messages: [agentMessage("I checked the inbox.")],
    });
    assert.deepEqual(
      followUpSuggestions(snapshot, homeOf({ inbox: [inboxRow] })),
      ["Triage remaining inbox", "What's next?", "Draft follow-up"],
    );
  });
});
