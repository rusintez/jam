import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadEvent, IWorkspaceEvent } from "@uikit/shell-api/contracts";
import { createFixtureTransport } from "../src/shell/transport/fixture";
import { fixtureThreadIds } from "../src/shell/transport/fixture-data";

const sendText = (
  transport: ReturnType<typeof createFixtureTransport>,
  threadId: string,
  mutationId: string,
  text: string,
) =>
  transport.sendMessage(threadId, {
    clientMutationId: mutationId,
    parts: [{ type: "text", text }],
  });

describe("fixture transport principal scope", () => {
  it("serves principal workspaces, inbox, and threads", async () => {
    const transport = createFixtureTransport();
    const me = await transport.getMe();
    assert.equal(me.isPrincipal, true);
    const general = await transport.listWorkspace("ws-general");
    assert.ok(general.threads.length >= 4);
    assert.ok(general.inbox.length >= 4);
    assert.equal(
      (await transport.getThreadSnapshot(fixtureThreadIds.launch)).thread.title,
      "Launch plan",
    );
    const readOnly = await transport.getThreadSnapshot(
      fixtureThreadIds.whatsapp,
    );
    assert.equal(readOnly.thread.readOnly, true);
    await assert.rejects(() => transport.listWorkspace("missing"));
    await assert.rejects(() => transport.getThreadSnapshot("missing"));
  });
});

describe("fixture transport member scope", () => {
  it("limits member views and rejects private threads", async () => {
    const transport = createFixtureTransport();
    transport.setMode("member");
    assert.equal(transport.getMode(), "member");
    const me = await transport.getMe();
    assert.equal(me.isPrincipal, false);
    assert.equal(me.capabilities.cos, false);
    const memberHome = await transport.listWorkspace("ws-general");
    assert.deepEqual(memberHome.threads.map(thread => thread.id).toSorted(), [
      "t-launch",
      "t-whatsapp",
    ]);
    await assert.rejects(
      () => transport.getThreadSnapshot(fixtureThreadIds.cos),
      /Forbidden/,
    );
  });
});

describe("fixture transport streaming", () => {
  it("streams simulated runs and updates inbox/thread summaries", async () => {
    const transport = createFixtureTransport({
      schedule: callback => callback(),
    });
    const threadEvents: IThreadEvent[] = [];
    const workspaceEvents: IWorkspaceEvent[] = [];
    const offThread = transport.subscribeThread(
      fixtureThreadIds.launch,
      0,
      event => threadEvents.push(event),
    );
    const offWorkspace = transport.subscribeWorkspace("ws-general", event =>
      workspaceEvents.push(event),
    );
    const snapshot = await transport.getThreadSnapshot(fixtureThreadIds.launch);
    const result = await sendText(
      transport,
      fixtureThreadIds.launch,
      "mut-send-1",
      "One more thing",
    );
    assert.equal(result.clientMutationId, "mut-send-1");
    assert.ok(result.seq > snapshot.seq);
    const types = threadEvents.map(event => event.type);
    for (const type of [
      "message.created",
      "run.started",
      "run.thought",
      "run.progress",
      "run.tool",
      "run.completed",
    ]) {
      assert.ok(types.includes(type as IThreadEvent["type"]), type);
    }
    assert.ok(workspaceEvents.some(event => event.type === "thread.updated"));
    assert.ok(workspaceEvents.some(event => event.type === "inbox.updated"));
    const updated = await transport.getThreadSnapshot(fixtureThreadIds.launch);
    assert.equal(updated.thread.lastAuthorName, "Astra");
    offThread();
    offWorkspace();
  });
});

describe("fixture transport replay", () => {
  it("replays events after a cursor", async () => {
    const transport = createFixtureTransport({
      schedule: callback => callback(),
    });
    const snapshot = await transport.getThreadSnapshot(fixtureThreadIds.launch);
    await sendText(transport, fixtureThreadIds.launch, "replay", "Replay me");
    const replay: IThreadEvent[] = [];
    const off = transport.subscribeThread(
      fixtureThreadIds.launch,
      snapshot.seq,
      event => replay.push(event),
    );
    assert.ok(replay.length > 0);
    assert.ok(replay.every(event => event.seq > snapshot.seq));
    off();
  });
});

describe("fixture transport guards", () => {
  it("enforces read-only and principal-only CoS", async () => {
    const transport = createFixtureTransport({ autoRespond: false });
    await assert.rejects(
      () => sendText(transport, fixtureThreadIds.whatsapp, "ro", "nope"),
      /read-only/,
    );
    transport.setMode("member");
    await assert.rejects(
      () => sendText(transport, fixtureThreadIds.cos, "member-cos", "cos"),
      /Forbidden/,
    );
  });
});

describe("fixture transport principal mutations", () => {
  it("creates threads and links chosen sandboxes", async () => {
    const transport = createFixtureTransport({ autoRespond: false });
    const created = await transport.createThread({
      workspaceId: "ws-general",
      title: "New thread",
      projectId: "proj-launch",
    });
    assert.equal(created.title, "New thread");
    const home = await transport.listWorkspace("ws-general");
    assert.ok(home.threads.some(thread => thread.id === created.id));
    const sandbox = await transport.createSandbox?.(
      "ws-general",
      "Launch sandbox",
    );
    assert.equal(sandbox?.name, "Launch sandbox");
    await transport.linkSandboxToThread?.(fixtureThreadIds.launch, sandbox!.id);
    const snapshot = await transport.getThreadSnapshot(fixtureThreadIds.launch);
    assert.ok(
      snapshot.resourceLinks.some(link => link.resourceId === sandbox!.id),
    );
    await assert.rejects(
      () =>
        transport.linkSandboxToThread?.(fixtureThreadIds.whatsapp, sandbox!.id),
      /read-only/,
    );
  });

  it("invites to threads and rejects read-only invites", async () => {
    const transport = createFixtureTransport({ autoRespond: false });
    const invite = await transport.inviteToThread({
      threadId: fixtureThreadIds.launch,
      email: "new@acme.test",
      role: "member",
    });
    assert.equal(invite.status, "pending");
    await assert.rejects(
      () =>
        transport.inviteToThread({
          threadId: fixtureThreadIds.whatsapp,
          email: "new@acme.test",
          role: "member",
        }),
      /read-only/,
    );
  });
});

describe("fixture transport member mutations", () => {
  it("rejects member thread and sandbox creation", async () => {
    const transport = createFixtureTransport({ autoRespond: false });
    transport.setMode("member");
    await assert.rejects(
      () => transport.createThread({ workspaceId: "ws-general", title: "No" }),
      /Forbidden/,
    );
    await assert.rejects(
      () => transport.createSandbox?.("ws-general", "Member sandbox"),
      /Forbidden/,
    );
  });
});

describe("fixture transport cancellation", () => {
  it("cancels a run before scheduled callbacks fire", async () => {
    const callbacks: Array<() => void> = [];
    const transport = createFixtureTransport({
      schedule: (callback: () => void) => callbacks.push(callback),
    });
    const events: IThreadEvent[] = [];
    transport.subscribeThread(fixtureThreadIds.launch, 0, event =>
      events.push(event),
    );
    const result = await sendText(
      transport,
      fixtureThreadIds.launch,
      "cancel-me",
      "cancel",
    );
    assert.equal(callbacks.length, 5);
    callbacks.shift()?.();
    const started = events.find(event => event.type === "run.started");
    assert.ok(started && started.type === "run.started");
    await transport.cancelRun(fixtureThreadIds.launch, started.runId);
    assert.ok(events.some(event => event.type === "run.aborted"));
    for (const callback of callbacks) callback();
    await transport.cancelRun(fixtureThreadIds.launch, "missing");
    assert.ok(result.messageId);
  });
});
