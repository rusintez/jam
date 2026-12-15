import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { Context } from "@earendil-works/chord/context";
import {
  SubmissionSettled,
  type SettledSubmissionRecord,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
import { withBoardContext } from "./context";
import type { AgentActivityStatus, AgentSubagentStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];
type ToolApi = Parameters<ToolRegistration["execute"]>[1];

export type ISubagentHost = {
  sql: () => SqlStorage;
  addEvent: (kind: string, data: unknown) => void;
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
  boardWire: () => string;
  runSession: (
    sessionId: string,
    task: string,
  ) => Promise<{ status: string; text?: string }>;
  createConversation: (context: Context) => Promise<{ id: string | number }>;
};

const startBackground = (
  host: ISubagentHost,
  sessionId: string,
  id: string,
  title: string,
  task: string,
) => {
  void host
    .runSession(sessionId, task)
    .then(result => {
      const status: AgentSubagentStatus =
        result.status === "done" ? "done" : "error";
      const text = result.text ?? "";
      host
        .sql()
        .exec(
          "UPDATE agent_subagents SET status = ?, result = ?, updated_at = ? WHERE id = ?",
          status,
          text.slice(0, 20_000),
          Date.now(),
          id,
        );
      host.addEvent("subagent", {
        id,
        title,
        status,
        result: text.slice(0, 2_000),
      });
    })
    .catch(() => {
      host
        .sql()
        .exec(
          "UPDATE agent_subagents SET status = 'error', updated_at = ? WHERE id = ?",
          Date.now(),
          id,
        );
      host.addEvent("subagent", { id, title, status: "error" });
    });
};

export const spawnAgent = async (
  host: ISubagentHost,
  args: unknown,
  context: Context,
) => {
  const task = String((args as { task?: unknown }).task ?? "").trim();
  if (!task) {
    return {
      output: [{ type: "text" as const, text: "A task is required." }],
      isError: true,
    };
  }
  const title = String(
    (args as { title?: unknown }).title ?? task.slice(0, 80),
  );
  const id = crypto.randomUUID();
  const now = Date.now();
  const child = await host.createConversation(context);
  host
    .sql()
    .exec(
      "INSERT INTO agent_subagents (id, title, session_id, status, result, created_at, updated_at) VALUES (?, ?, ?, 'running', '', ?, ?)",
      id,
      title,
      String(child.id),
      now,
      now,
    );
  host.addEvent("subagent", { id, title, status: "running" });
  startBackground(
    host,
    String(child.id),
    id,
    title,
    withBoardContext(host.boardWire(), task),
  );
  return {
    output: [
      {
        type: "text" as const,
        text: `Started background subagent ${id}. Continue the conversation; its result will appear in activity.`,
      },
    ],
  };
};

const startChild = async (api: ToolApi, context: Context) => {
  const child = await api.commit(async tx => {
    const existing = (
      await tx.scanConversations({ ownerTaskId: api.taskId }, 1)
    ).items[0];
    if (existing) return existing.id;
    const created = await tx.createConversation({
      ownership: { kind: "task", taskId: api.taskId },
    });
    return created.id;
  }, context);
  return api.conversation(child, context);
};

const finishChild = async (
  host: ISubagentHost,
  settled: SettledSubmissionRecord,
  eventId: string,
  api: ToolApi,
  context: Context,
) => {
  if (settled.status !== "done" || settled.type === "write") {
    host.finishActivity(eventId, "error");
    return {
      output: [
        {
          type: "text" as const,
          text: `Subagent ended: ${settled.status}`,
        },
      ],
      isError: true,
    };
  }
  const entry = await api.commit(tx => tx.entry(settled.answer), context);
  const message = entry?.model?.[0] as AssistantMessage | undefined;
  host.finishActivity(eventId, "done");
  const text =
    message?.content
      .filter(part => part.type === "text")
      .map(part => (part.type === "text" ? part.text : ""))
      .join("\n") || "Subagent completed.";
  return { output: [{ type: "text" as const, text }] };
};

export const delegateAgent = async (
  host: ISubagentHost,
  args: unknown,
  api: ToolApi,
  context: Context,
) => {
  const task = String((args as { task?: unknown }).task ?? "").trim();
  if (!task) {
    return {
      output: [{ type: "text" as const, text: "A task is required." }],
      isError: true,
    };
  }
  const eventId = `subagent:${api.taskId}`;
  const signal = await api.readSignal(SubmissionSettled, "answered", context);
  if (signal?.kind === "value") {
    return finishChild(host, signal.value, eventId, api, context);
  }
  const conversation = await startChild(api, context);
  if (!conversation) {
    return {
      output: [{ type: "text" as const, text: "Could not start subagent." }],
      isError: true,
    };
  }
  host.addActivity(eventId, "subagent", `Delegated: ${task}`);
  await conversation.submit(
    {
      type: "input",
      content: withBoardContext(host.boardWire(), task),
      requestId: `subagent:${api.taskId}`,
      notify: { taskId: api.taskId, key: "answered" },
    },
    context,
  );
  return {
    kind: "sleep" as const,
    signals: [SubmissionSettled.key("answered")],
  };
};
