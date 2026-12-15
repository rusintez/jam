import type { Context } from "@earendil-works/chord/context";
import type { createModels } from "@earendil-works/pi-ai/models";
import type { PiHarness } from "agents/harness/pi";
import type { IAgentAction, IBoardSnapshot } from "@uikit/protocol";
import { addsBoardObjects, fallbackSuggestionList } from "../suggestions";
import { suggestionContext } from "./context";
import type { AgentMessage } from "./messages";
import type { IRecoveryHost } from "./recovery";
import type { AgentActivityStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type ISuggestionHostDeps = {
  sql: () => SqlStorage;
  boardSelected: () => string[];
  boardSnapshot: () => IBoardSnapshot | null;
  models: ReturnType<typeof createModels>;
  save: (message: AgentMessage) => void;
  addEvent: (kind: string, data: unknown) => void;
  schedule: (task: Promise<unknown>) => void;
};

export const createSuggestionHost = (deps: ISuggestionHostDeps) => ({
  sql: deps.sql,
  fallback: (actions: IAgentAction[] = []) =>
    fallbackSuggestionList(
      deps.boardSelected().length > 0,
      Boolean(deps.boardSnapshot()?.doc.order.length) ||
        addsBoardObjects(actions),
    ),
  context: () => suggestionContext(deps.boardSnapshot(), deps.boardSelected()),
  complete: async (systemPrompt: string, content: string) => {
    const model = deps.models.getModel("deepseek", "deepseek-flash");
    if (!model) return null;
    const result = await deps.models.complete(
      model,
      {
        systemPrompt,
        messages: [
          {
            role: "user",
            content,
            timestamp: Date.now(),
          },
        ],
      },
      {
        maxTokens: 180,
        temperature: 0.5,
        signal: AbortSignal.timeout(4_000),
      },
    );
    return result.content
      .filter(part => part.type === "text")
      .map(part => (part.type === "text" ? part.text : ""))
      .join("");
  },
  save: deps.save,
  addEvent: deps.addEvent,
  schedule: deps.schedule,
});

export type ISubagentHostDeps = {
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
  harness: () => PiHarness;
};

export const createSubagentHost = (deps: ISubagentHostDeps) => ({
  sql: deps.sql,
  addEvent: deps.addEvent,
  addActivity: deps.addActivity,
  finishActivity: deps.finishActivity,
  boardWire: deps.boardWire,
  runSession: (sessionId: string, task: string) =>
    deps.harness().session(sessionId).prompt(task),
  createConversation: async (context: Context) => {
    const pi = await deps.harness().pi();
    return pi.createConversation(
      {
        ownership: { kind: "ownerless" },
        agent: {
          model: { provider: "deepseek", modelId: "deepseek-flash" },
          maxTurns: 200,
          tools: null,
          modelTools: null,
        },
      },
      context,
    );
  },
});

export type IRecoveryHostDeps = {
  sql: () => SqlStorage;
  addEvent: (kind: string, data: unknown) => void;
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void;
  save: (message: AgentMessage) => void;
  harness: () => PiHarness;
};

export const createRecoveryHost = (deps: IRecoveryHostDeps): IRecoveryHost => ({
  sql: deps.sql,
  addEvent: deps.addEvent,
  finishActivity: deps.finishActivity,
  save: deps.save,
  sessionBusy: (sessionId?: string) =>
    sessionId
      ? deps.harness().session(sessionId).busy()
      : deps.harness().session().busy(),
  sessionMessages: (sessionId?: string) =>
    sessionId
      ? deps.harness().session(sessionId).messages()
      : deps.harness().session().messages(),
});
