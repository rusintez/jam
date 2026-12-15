import type { AgentActivityStatus } from "./status";

export type IAgentAddActivityHost = {
  addActivity: (
    id: string,
    kind: string,
    label: string,
    status?: AgentActivityStatus,
  ) => void;
};

export type IAgentFinishActivityHost = {
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void;
};

export type IAgentActivityHost = IAgentAddActivityHost &
  IAgentFinishActivityHost;

export type IAgentEventHost = {
  addEvent: (kind: string, data: unknown) => void;
};
