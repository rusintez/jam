import type { PiHarness } from "agents/harness/pi";
import type { IAgentAttachment } from "../attachments";
import type { IAgentAction } from "@uikit/protocol";
import { fallbackText, requestText } from "./context";
import type { AgentMessage } from "./messages";
import type { IAgentAddActivityHost, IAgentEventHost } from "./host-types";

type PromptResult = Awaited<ReturnType<PiHarness["prompt"]>>;

export type IAskHost = IAgentAddActivityHost &
  IAgentEventHost & {
    prepareBoardWire: (context: string) => Promise<string>;
    save: (message: AgentMessage) => void;
    startRun: (runId: string, messageId: string) => Promise<void>;
    resetActions: () => void;
    setAttachments: (attachments: IAgentAttachment[]) => void;
    configureRoot: () => Promise<void>;
    pendingSubagentResults: () => { ids: string[]; text: string };
    promptInput: (
      text: string,
      attachments: IAgentAttachment[],
    ) => Promise<string | readonly unknown[]>;
    runPrompt: (input: string | readonly unknown[]) => Promise<PromptResult>;
    markSubagentsDelivered: (ids: string[]) => void;
    saveBoardState: () => void;
    finishRun: (
      runId: string,
      status: "done" | "error",
      reason?: string,
    ) => Promise<boolean>;
    latestAssistantAfter: (messageId: string) => AgentMessage | null;
    pendingActions: () => IAgentAction[];
    publishAssistant: (
      message: string,
      text: string,
      actions: IAgentAction[],
    ) => AgentMessage;
    maybeCompactAfterRun: (messages: readonly unknown[]) => Promise<void>;
  };

const replyFromResult = async (
  host: IAskHost,
  message: string,
  userId: string,
  result: PromptResult,
  finalized: boolean,
) => {
  const existing = finalized ? null : host.latestAssistantAfter(userId);
  if (existing) return existing;
  const actions = host.pendingActions();
  const text =
    result.text?.trim() || fallbackText(result.reason, actions.length);
  const assistant = host.publishAssistant(message, text, actions);
  await host.maybeCompactAfterRun(result.messages).catch(() => undefined);
  return assistant;
};

export const askAgent = async (
  host: IAskHost,
  message: string,
  context: string,
  attachments: IAgentAttachment[] = [],
) => {
  const wire = await host.prepareBoardWire(context);
  const user: AgentMessage = {
    id: crypto.randomUUID(),
    role: "user",
    text: message,
    actions: [],
    attachments,
    createdAt: Date.now(),
  };
  host.save(user);
  const runId = crypto.randomUUID();
  host.addActivity(runId, "run", "Thinking…");
  host.addEvent("run", { status: "running", runId });
  await host.startRun(runId, user.id);
  host.resetActions();
  host.setAttachments(attachments);
  await host.configureRoot();
  const background = host.pendingSubagentResults();
  const prompt = await host.promptInput(
    requestText(wire, message, background.text),
    attachments,
  );
  const result = await host.runPrompt(prompt);
  if (result.status === "done") {
    host.markSubagentsDelivered(background.ids);
    host.saveBoardState();
  }
  const finalized = await host.finishRun(
    runId,
    result.status === "done" ? "done" : "error",
    result.reason,
  );
  host.addEvent("run", {
    status: result.status,
    reason: result.reason,
    runId,
  });
  return replyFromResult(host, message, user.id, result, finalized);
};
