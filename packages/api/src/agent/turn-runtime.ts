import type { Context } from "@earendil-works/chord/context";
import type { PiHarness } from "agents/harness/pi";
import type { IAgentAttachment } from "../attachments";
import type { Env } from "../env";
import { buildPromptInput } from "./context";
import { expiredRunRows } from "./runs";
import type { AgentActivityStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type IAgentTurnHost = {
  env: Env;
  sql: () => SqlStorage;
  harness: () => PiHarness;
  agentContext: () => Context | null;
  docId: () => string | null;
  addActivity: (
    id: string,
    kind: string,
    label: string,
    status?: AgentActivityStatus,
  ) => void;
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void;
  addEvent: (kind: string, data: unknown) => void;
  saveTimeoutReply: (userMessageId: string) => void;
};

export const agentTimeoutRuns = async (host: IAgentTurnHost) => {
  const expired = expiredRunRows(host.sql(), Date.now());
  if (!expired.length) return;
  await host.harness().abort();
  for (const run of expired) {
    host
      .sql()
      .exec("UPDATE agent_runs SET status = 'timeout' WHERE id = ?", run.id);
    host.finishActivity(run.id, "error", "60-minute wall-clock limit");
    host.saveTimeoutReply(run.message_id);
  }
};

export const agentCompactContext = async (
  host: IAgentTurnHost,
  label = "Compacting context…",
) => {
  const context = host.agentContext();
  if (!context) return;
  const pi = await host.harness().pi();
  const root = await pi.root(context);
  const eventId = `compaction:${crypto.randomUUID()}`;
  host.addActivity(eventId, "compaction", label);
  const taskId = await root.compact(
    "Preserve board goals, decisions, constraints, unresolved questions, object IDs, memory entries, and applied-action outcomes. Drop raw tool output and fetched page text.",
    context,
  );
  void pi
    .waitForTask(taskId, context)
    .then(() => host.finishActivity(eventId, "done"))
    .catch(() => host.finishActivity(eventId, "error"));
};

export const agentMaybeCompactAfterRun = async (
  host: IAgentTurnHost,
  messages: readonly unknown[],
) => {
  if (!host.agentContext()) return;
  const chars = messages.reduce(
    (total: number, message) => total + JSON.stringify(message).length,
    0,
  );
  if (chars < 600_000) return;
  await agentCompactContext(host, "Compacting after run…");
};

export const agentPromptInput = async (
  host: IAgentTurnHost,
  text: string,
  attachments: IAgentAttachment[],
) => {
  const docId = host.docId();
  if (!docId) return text;
  return buildPromptInput(host.env.WORKSPACES, docId, text, attachments);
};

const watchUpdate = (
  host: IAgentTurnHost,
  call: {
    kind: string;
    value?: { docs?: Record<string, unknown> };
  },
) => {
  if (call.kind !== "value" || !call.value?.docs) return;
  const live = call.value.docs["pi.live"] as
    | { generation?: { message?: { content?: unknown[] } } }
    | undefined;
  const content = live?.generation?.message?.content;
  if (!Array.isArray(content)) return;
  const text = content
    .filter(part => (part as { type?: string }).type === "text")
    .map(part => String((part as { text?: string }).text ?? ""))
    .join("");
  const thinking = content
    .filter(part => (part as { type?: string }).type === "thinking")
    .map(part => String((part as { thinking?: string }).thinking ?? ""))
    .join("");
  return { text, thinking };
};

export const agentRunPrompt = async (
  host: IAgentTurnHost,
  input: string | readonly unknown[],
) => {
  const session = host.harness().session();
  const watch = await session.watch().catch(() => null);
  let lastText = "";
  let lastThinking = "";
  watch?.start(async call => {
    const update = watchUpdate(host, call);
    if (!update) return;
    if (update.text === lastText && update.thinking === lastThinking) return;
    lastText = update.text;
    lastThinking = update.thinking;
    host.addEvent("delta", update);
  });
  try {
    return await host
      .harness()
      .prompt(input as Parameters<PiHarness["prompt"]>[0]);
  } finally {
    await watch?.stop();
  }
};

export const agentConfigureRoot = async (host: IAgentTurnHost) => {
  const context = host.agentContext();
  if (!context) return;
  const pi = await host.harness().pi();
  const root = await pi.root(context);
  await root.configure(
    {
      model: { provider: "deepseek", modelId: "deepseek-flash" },
      maxTurns: 200,
      tools: null,
      modelTools: null,
    },
    context,
  );
};
