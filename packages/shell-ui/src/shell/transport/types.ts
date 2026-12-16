import type {
  IAuthProviders,
  IInviteAcceptResult,
  IInviteInput,
  IInvitePreview,
  IInviteSummary,
  IMcpToken,
  IMcpTokenCreated,
  IMcpTokenRevoked,
  IMeResponse,
  ISendMessageInput,
  ISendMessageResult,
  IThreadEvent,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export type IShellTransport = {
  getAuthProviders(): Promise<IAuthProviders>;
  devSignIn?(): Promise<void>;
  signOut(): Promise<void>;
  getMe(): Promise<IMeResponse>;
  listWorkspace(workspaceId: string): Promise<IWorkspaceHome>;
  getThreadSnapshot(threadId: string, after?: number): Promise<IThreadSnapshot>;
  sendMessage(
    threadId: string,
    input: ISendMessageInput,
  ): Promise<ISendMessageResult>;
  createThread?(input: {
    workspaceId: string;
    projectId?: string | null;
    title: string;
    readOnly?: boolean;
    sandboxIds?: string[];
  }): Promise<IThreadSummary>;
  inviteToThread?(input: IInviteInput): Promise<IInviteSummary>;
  getInvitePreview(token: string): Promise<IInvitePreview>;
  acceptInvite(token: string): Promise<IInviteAcceptResult>;
  listMcpTokens?(): Promise<IMcpToken[]>;
  createMcpToken?(input?: { name?: string }): Promise<IMcpTokenCreated>;
  revokeMcpToken?(tokenId: string): Promise<IMcpTokenRevoked>;
  createSandbox?(
    workspaceId: string,
    name: string,
  ): Promise<import("@uikit/shell-api/contracts").ISandboxSummary>;
  linkSandboxToThread?(threadId: string, sandboxId: string): Promise<void>;
  cancelRun?(threadId: string, runId: string): Promise<void>;
  resolveApproval?(
    threadId: string,
    approvalId: string,
    decision: "approved" | "denied",
  ): Promise<void>;
  subscribeWorkspace(
    workspaceId: string,
    onEvent: (event: IWorkspaceEvent) => void,
  ): () => void;
  subscribeThread(
    threadId: string,
    after: number,
    onEvent: (event: IThreadEvent) => void,
  ): () => void;
};
