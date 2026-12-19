import type { IAgentAction, IBoardSnapshot } from "@uikit/protocol";

export type IEvalToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: string;
  isError?: boolean;
};

export type IEvalUsage = {
  inputTokens: number;
  outputTokens: number;
  cost: number;
};

export type IEvalStoredAsset = {
  key: string;
  mimeType: string;
  bytes: number;
  signature: string;
};

export type IEvalTrace = {
  toolCalls: IEvalToolCall[];
  finalText: string;
  status: "done" | "unanswered";
  reason?: string;
  failureDetail?: string;
  usage?: IEvalUsage;
  imageActions: IAgentAction[];
  storedAssets: IEvalStoredAsset[];
};

export type IEvalArgsPredicate = (args: Record<string, unknown>) => boolean;

export type IEvalActionExpectation = {
  type: string;
  where?: (action: Record<string, unknown>) => boolean;
};

export type IEvalAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

export type IEvalExpectation = {
  tools?: readonly string[];
  toolSequence?: readonly string[];
  forbiddenTools?: readonly string[];
  noTools?: boolean;
  noToolErrors?: boolean;
  toolErrors?: readonly string[];
  noImageActions?: boolean;
  toolArgs?: Readonly<Record<string, IEvalArgsPredicate>>;
  skill?: string;
  actions?: readonly IEvalActionExpectation[];
  imageActions?: readonly IEvalActionExpectation[];
  finalText?: RegExp;
};

export type IEvalScenario = {
  id: string;
  title: string;
  category: "tool" | "skill" | "workflow";
  prompt: string;
  turns?: readonly string[];
  board?: IBoardSnapshot;
  selected?: readonly string[];
  viewport?: readonly [number, number, number];
  attachments?: readonly IEvalAttachment[];
  mockToolError?: { tool: string; message: string };
  maxTurns?: number;
  expect: IEvalExpectation;
};
