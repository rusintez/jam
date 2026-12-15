export const AGENT_ACTIVITY_STATUSES = [
  "running",
  "done",
  "error",
  "timeout",
  "aborted",
  "interrupted",
] as const;

export type AgentActivityStatus = (typeof AGENT_ACTIVITY_STATUSES)[number];

export const AGENT_SUBAGENT_STATUSES = ["running", "done", "error"] as const;

export type AgentSubagentStatus = (typeof AGENT_SUBAGENT_STATUSES)[number];
