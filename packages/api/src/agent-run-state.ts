export const AGENT_RUN_STATUSES = [
  "running",
  "done",
  "error",
  "timeout",
  "aborted",
  "recovered",
] as const;

export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

export type FinalAgentRunStatus = Exclude<
  AgentRunStatus,
  "running" | "recovered"
>;

export const isRunningRun = (status: AgentRunStatus) => status === "running";

export const canFinalizeRun = (status: AgentRunStatus) => status === "running";

export const isTerminalRun = (status: AgentRunStatus) =>
  status === "done" ||
  status === "error" ||
  status === "timeout" ||
  status === "aborted" ||
  status === "recovered";
