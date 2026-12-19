import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { AgentCore } from "../src/agent/core";
import type { IAskHost } from "../src/agent/turn-ask";
import { askAgent } from "../src/agent/turn-ask";
import type { AgentMessage } from "../src/agent/messages";
import type { IAgentAction } from "@uikit/protocol";
import type { Env } from "../src/env";

const action: IAgentAction = {
  type: "add_sticky",
  text: "note",
  x: 10,
  y: 20,
};

const message = (overrides: Partial<AgentMessage> = {}): AgentMessage => ({
  id: "m-1",
  role: "assistant",
  text: "reply",
  actions: [],
  createdAt: 1,
  ...overrides,
});

const promptResult = (overrides: Record<string, unknown> = {}) =>
  ({
    status: "done",
    text: "hello",
    reason: undefined,
    messages: [{ role: "assistant" }],
    ...overrides,
  }) as unknown as Awaited<ReturnType<IAskHost["runPrompt"]>>;

const makeHost = () => ({
  prepareBoardWire: vi.fn(async () => "wire"),
  save: vi.fn(),
  addActivity: vi.fn(),
  addEvent: vi.fn(),
  startRun: vi.fn(async () => undefined),
  resetActions: vi.fn(),
  setAttachments: vi.fn(),
  configureRoot: vi.fn(async () => undefined),
  pendingSubagentResults: vi.fn(() => ({ ids: ["sub-1"], text: "subagent" })),
  promptInput: vi.fn(async (text: string) => text),
  runPrompt: vi.fn(async () => promptResult()),
  markSubagentsDelivered: vi.fn(),
  saveBoardState: vi.fn(),
  finishRun: vi.fn(
    async (_runId: string, _status: string, _reason?: string) => true,
  ),
  latestAssistantAfter: vi.fn(() => null),
  pendingActions: vi.fn((): IAgentAction[] => []),
  publishAssistant: vi.fn(
    (_message: string, text: string, actions: IAgentAction[]) =>
      message({ text, actions }),
  ),
  maybeCompactAfterRun: vi.fn(async () => undefined),
});

const hostFor = (overrides: Partial<IAskHost> = {}) =>
  ({ ...makeHost(), ...overrides }) as ReturnType<typeof makeHost>;

describe("agent turn success and failure", () => {
  it("completes a successful run and publishes the reply", async () => {
    const host = hostFor();
    const reply = await askAgent(host, "hello", "context", []);
    assert.equal(reply.text, "hello");
    assert.equal(host.prepareBoardWire.mock.calls.length, 1);
    assert.equal(host.startRun.mock.calls.length, 1);
    assert.equal(host.resetActions.mock.calls.length, 1);
    assert.equal(host.configureRoot.mock.calls.length, 1);
    assert.equal(host.markSubagentsDelivered.mock.calls[0]?.[0]?.[0], "sub-1");
    assert.equal(host.saveBoardState.mock.calls.length, 1);
    assert.equal(host.publishAssistant.mock.calls.length, 1);
    assert.equal(host.maybeCompactAfterRun.mock.calls.length, 1);
    assert.equal(host.addEvent.mock.calls.length, 2);
  });

  it("reports failed runs with fallback text and queued actions", async () => {
    const host = hostFor({
      runPrompt: vi.fn(async () =>
        promptResult({ status: "error", text: "", reason: "timeout" }),
      ),
      pendingActions: vi.fn(() => [action]),
    });
    const reply = await askAgent(host, "hello", "context");
    assert.equal(host.saveBoardState.mock.calls.length, 0);
    assert.equal(host.finishRun.mock.calls[0]?.[1], "error");
    assert.equal(host.publishAssistant.mock.calls[0]?.[2]?.length, 1);
    assert.ok(reply.text.length > 0);
    assert.deepEqual(reply.actions, [action]);
  });
});

describe("agent turn finalization", () => {
  it("returns an existing assistant reply when finalization did not complete", async () => {
    const existing = message({ id: "existing", text: "already saved" });
    const host = hostFor({
      finishRun: vi.fn(async () => false),
      latestAssistantAfter: vi.fn(() => existing),
    });
    const reply = await askAgent(host, "hello", "context");
    assert.equal(reply, existing);
    assert.equal(host.publishAssistant.mock.calls.length, 0);
    assert.equal(host.maybeCompactAfterRun.mock.calls.length, 0);
  });

  it("propagates prompt preparation and model failures", async () => {
    const prepare = hostFor({
      prepareBoardWire: vi.fn(async () => {
        throw new Error("board unavailable");
      }),
    });
    await assert.rejects(
      () => askAgent(prepare, "hello", "context"),
      /board unavailable/,
    );
    const run = hostFor({
      runPrompt: vi.fn(async () => {
        throw new Error("model down");
      }),
    });
    await assert.rejects(() => askAgent(run, "hello", "context"), /model down/);
    assert.equal(run.finishRun.mock.calls.length, 0);
  });
});

describe("agent core actions", () => {
  it("queues valid proposals, rejects invalid ones, and resets actions", () => {
    const core = new AgentCore({
      env: {} as Env,
      sql: () => {
        throw new Error("sql should not be used");
      },
      broadcast: vi.fn(),
      schedule: vi.fn(),
    });
    const invalid = core.propose({ actions: [{ type: "bad" }] });
    assert.match(
      (invalid.output[0] as { text?: string }).text ?? "",
      /Invalid action proposal/,
    );
    const valid = core.propose({ actions: [action] });
    assert.match(
      (valid.output[0] as { text?: string }).text ?? "",
      /Queued 1 board edit/,
    );
    core.pushImageAction({ ...action, type: "add_image", src: "x", alt: "a" });
    assert.equal(core.allActions().length, 2);
    core.resetActions();
    assert.equal(core.allActions().length, 0);
  });
});
