import type { IAgentAction } from "@uikit/protocol";
import type { IAgentEvent } from "../agent-turns";

export type AgentEvent = IAgentEvent;

export type AgentActivity = {
  id: string;
  kind: string;
  label: string;
  status: string;
  createdAt: number;
};

export type AgentAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

export type AgentMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions: IAgentAction[];
  suggestions?: string[];
  attachments?: AgentAttachment[];
  applied?: boolean;
  createdAt: number;
};
