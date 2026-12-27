import type {
  IOnboarding,
  IOnboardingPatch,
  ISetupHelp,
  ISetupPreferencesPatch,
  ISetupSuggestion,
  IWorkspaceSetup,
  IThreadStyleGuideResponse,
  IWorkspaceStyleGuideBuildResponse,
  IWorkspaceStyleGuideInput,
  IWorkspaceStyleGuideResponse,
  IWorkspaceStyleGuideUrlInput,
} from "@uikit/shell-api/contracts";
import type {
  IAuditList,
  IAuthProviders,
  IAccountEvent,
  IApprovalPolicy,
  IArtifactComment,
  IArtifactCommentInput,
  IArtifactCommentUpdate,
  IArtifactDetail,
  IArtifactList,
  IArtifactRenameInput,
  IBoardAsset,
  IBoardCommentCreate,
  IBoardCommentReply,
  IBoardCommentThread,
  IBoardCreateInput,
  IBoardEvent,
  IBoardLinkList,
  IBoardList,
  IBoardRenameInput,
  IBoardSaveResult,
  IBoardSnapshot,
  IBoardSummary,
  IBoardVersionList,
  IResourceLinkAccess,
  IFileArtifactResult,
  IGoogleConnectStatus,
  IMicrosoftConnectStatus,
  IProjectStyleGuideInput,
  IProjectStyleGuideList,
  IProjectStyleGuideResponse,
  IResource,
  IResourceDetail,
  ISite,
  ISiteInput,
  ISiteList,
  ISiteUpdateInput,
  ISandboxSummary,
  IShellTab,
  IInviteAcceptResult,
  IInviteInput,
  IInvitePreview,
  IInviteSummary,
  IMcpToken,
  IMcpTokenCreated,
  IMcpTokenRevoked,
  IMeResponse,
  IProject,
  IProjectCreateInput,
  IProjectReorderInput,
  IProjectUpdateInput,
  IRemoveThreadMemberResult,
  IPushConfig,
  IPushSubscribeInput,
  IPushSubscribeResult,
  IPushTestResult,
  ISendMessageInput,
  ISendMessageResult,
  IThreadEvent,
  IThreadMessagePage,
  IThreadModeInput,
  IThreadModelInput,
  IThreadSnapshot,
  IThreadSuggestions,
  IThreadSummary,
  IUpdateResourceInput,
  IUpdateThreadInput,
  IUploadFileResult,
  IUserSessions,
  IWorkspaceDesktopSession,
  IWorkspaceDesktopState,
  IWorkspaceEvent,
  IWorkspaceModelInput,
  IWorkspaceFileContent,
  IWorkspaceFiles,
  IWorkspaceHome,
  IScheduleList,
  ISkill,
  ISkillInput,
  ISkills,
  ISpeechConfig,
  ISpeechLanguage,
  ISpeechTranscription,
  IWorkspaceRuntime,
  IWorkspaceSchedules,
  IWorkspaceSummary,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";

export type IShellBoardPresenceUser = {
  clientId: string;
  userId?: string;
  name: string;
  color?: string;
  picture?: string;
};

export type IShellBoardCursor = {
  clientId: string;
  name: string;
  color?: string;
  editing?: string | null;
  cursor: { x: number; y: number };
};

export type IShellBoardSubscriptionHandlers = {
  onSnapshot: (snapshot: IBoardSnapshot, rev?: number) => void;
  onPresence?: (users: IShellBoardPresenceUser[]) => void;
  onCursor?: (cursor: IShellBoardCursor) => void;
  onEvent?: (event: IBoardEvent) => void;
};

export type IShellTransport = {
  getAuthProviders(): Promise<IAuthProviders>;
  devSignIn?(): Promise<void>;
  signOut(): Promise<void>;
  listSessions?(): Promise<IUserSessions>;
  revokeSession?(sessionId: string): Promise<void>;
  revokeOtherSessions?(): Promise<{ revoked: number }>;
  getMe(): Promise<IMeResponse>;
  listWorkspace(workspaceId: string): Promise<IWorkspaceHome>;
  createWorkspace?(input: { name: string }): Promise<IWorkspaceSummary>;
  renameWorkspace?(
    workspaceId: string,
    input: { name: string },
  ): Promise<IWorkspaceSummary>;
  assistSetup?(id: string, input: ISetupHelp): Promise<ISetupSuggestion | null>;
  getOnboarding?(id: string): Promise<IOnboarding>;
  saveOnboarding?(id: string, input: IOnboardingPatch): Promise<IOnboarding>;
  getWorkspaceSetup?(id: string): Promise<IWorkspaceSetup>;
  saveWorkspaceSetup?(
    id: string,
    input: ISetupPreferencesPatch,
  ): Promise<IWorkspaceSetup>;
  setWorkspaceApprovalPolicy?(
    workspaceId: string,
    approvalPolicy: IApprovalPolicy,
  ): Promise<IWorkspaceSummary>;
  setWorkspaceModel?(
    workspaceId: string,
    input: IWorkspaceModelInput,
  ): Promise<IWorkspaceSummary>;
  deleteWorkspace?(workspaceId: string): Promise<void>;
  uploadWorkspaceImage?(
    workspaceId: string,
    file: File,
  ): Promise<IWorkspaceSummary>;
  removeWorkspaceImage?(workspaceId: string): Promise<IWorkspaceSummary>;
  markInboxRead?(threadId: string, readThrough: number): Promise<void>;
  getThreadSnapshot(threadId: string, after?: number): Promise<IThreadSnapshot>;
  getThreadSuggestions?(threadId: string): Promise<IThreadSuggestions>;
  getThreadMessages?(
    threadId: string,
    options?: { before?: number; limit?: number },
  ): Promise<IThreadMessagePage>;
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
  updateThread?(
    threadId: string,
    input: IUpdateThreadInput,
  ): Promise<IThreadSummary>;
  setThreadModel?(
    threadId: string,
    input: IThreadModelInput,
  ): Promise<IThreadSummary>;
  setThreadMode?(
    threadId: string,
    input: IThreadModeInput,
  ): Promise<IThreadSummary>;
  archiveThread?(threadId: string): Promise<IThreadSummary>;
  createProject?(
    workspaceId: string,
    input: IProjectCreateInput,
  ): Promise<IProject>;
  updateProject?(
    workspaceId: string,
    projectId: string,
    input: IProjectUpdateInput,
  ): Promise<IProject>;
  archiveProject?(workspaceId: string, projectId: string): Promise<IProject>;
  reorderProjects?(
    workspaceId: string,
    input: IProjectReorderInput,
  ): Promise<IProject[]>;
  inviteToThread?(input: IInviteInput): Promise<IInviteSummary>;
  revokeInvite?(inviteId: string): Promise<void>;
  addThreadMember?(
    threadId: string,
    userId: string,
  ): Promise<{ added: boolean; threadId: string; userId: string }>;
  removeThreadMember?(
    threadId: string,
    userId: string,
  ): Promise<IRemoveThreadMemberResult>;
  getInvitePreview(token: string): Promise<IInvitePreview>;
  acceptInvite(token: string): Promise<IInviteAcceptResult>;
  uploadFile?(
    threadId: string,
    file: File,
    text?: string,
  ): Promise<IUploadFileResult>;
  openFileArtifact?(fileId: string): Promise<IFileArtifactResult>;
  listMcpTokens?(): Promise<IMcpToken[]>;
  createMcpToken?(input?: { name?: string }): Promise<IMcpTokenCreated>;
  revokeMcpToken?(tokenId: string): Promise<IMcpTokenRevoked>;
  getPushConfig?(): Promise<IPushConfig>;
  subscribePush?(input: IPushSubscribeInput): Promise<IPushSubscribeResult>;
  unsubscribePush?(endpoint: string): Promise<void>;
  testPush?(workspaceId?: string): Promise<IPushTestResult>;
  getSpeechConfig?(): Promise<ISpeechConfig>;
  transcribeSpeech?(
    audio: Blob,
    language: ISpeechLanguage,
  ): Promise<ISpeechTranscription>;
  getWorkspaceFiles?(
    workspaceId: string,
    sandboxId: string,
  ): Promise<IWorkspaceFiles>;
  readWorkspaceFile?(
    workspaceId: string,
    sandboxId: string,
    path: string,
  ): Promise<IWorkspaceFileContent>;
  getWorkspaceRuntime?(
    workspaceId: string,
    sandboxId: string,
  ): Promise<IWorkspaceRuntime>;
  ensureWorkspaceDesktop?(
    workspaceId: string,
    sandboxId: string,
    retry?: boolean,
  ): Promise<IWorkspaceDesktopState>;
  createWorkspaceDesktopSession?(
    workspaceId: string,
    sandboxId: string,
  ): Promise<IWorkspaceDesktopSession>;
  renameSandbox?(
    workspaceId: string,
    sandboxId: string,
    name: string,
  ): Promise<ISandboxSummary>;
  deleteSandbox?(workspaceId: string, sandboxId: string): Promise<void>;
  listShellTabs?(workspaceId: string, sandboxId: string): Promise<IShellTab[]>;
  createShellTab?(workspaceId: string, sandboxId: string): Promise<IShellTab>;
  closeShellTab?(
    workspaceId: string,
    sandboxId: string,
    tabId: string,
  ): Promise<void>;
  getWorkspaceTeam?(workspaceId: string): Promise<IWorkspaceTeam>;
  getGoogleConnection?(workspaceId: string): Promise<IGoogleConnectStatus>;
  disconnectGoogle?(workspaceId: string): Promise<IGoogleConnectStatus>;
  getMicrosoftConnection?(
    workspaceId: string,
  ): Promise<IMicrosoftConnectStatus>;
  disconnectMicrosoft?(workspaceId: string): Promise<IMicrosoftConnectStatus>;
  listWorkspaceAudit?(
    workspaceId: string,
    query?: {
      limit?: number;
      before?: string;
      kind?: string;
      actor?: string;
      threadId?: string;
    },
  ): Promise<IAuditList>;
  listWorkspaceSchedules?(workspaceId: string): Promise<IWorkspaceSchedules>;
  cancelWorkspaceSchedule?(
    workspaceId: string,
    scheduleId: string,
    threadId: string,
  ): Promise<void>;
  listThreadSchedules?(threadId: string): Promise<IScheduleList>;
  cancelThreadSchedule?(threadId: string, scheduleId: string): Promise<void>;
  listWorkspaceSkills?(workspaceId: string): Promise<ISkills>;
  createWorkspaceSkill?(
    workspaceId: string,
    input: ISkillInput,
  ): Promise<ISkill>;
  updateWorkspaceSkill?(
    workspaceId: string,
    skillId: string,
    input: ISkillInput,
  ): Promise<ISkill>;
  archiveWorkspaceSkill?(workspaceId: string, skillId: string): Promise<void>;
  listWorkspaceArtifacts?(
    workspaceId: string,
    query?: {
      q?: string;
      kind?: string;
      projectId?: string;
      threadId?: string;
    },
  ): Promise<IArtifactList>;
  listThreadArtifacts?(threadId: string): Promise<IArtifactList>;
  getArtifact?(artifactId: string): Promise<IArtifactDetail>;
  createArtifactComment?(
    artifactId: string,
    input: IArtifactCommentInput,
  ): Promise<IArtifactComment>;
  updateArtifactComment?(
    artifactId: string,
    commentId: string,
    input: IArtifactCommentUpdate,
  ): Promise<IArtifactComment>;
  renameArtifact?(
    artifactId: string,
    input: IArtifactRenameInput,
  ): Promise<IArtifactDetail>;
  archiveArtifact?(artifactId: string): Promise<void>;
  listWorkspaceBoards?(
    workspaceId: string,
    query?: { threadId?: string },
  ): Promise<IBoardList>;
  listThreadBoards?(threadId: string): Promise<IBoardList>;
  getBoard?(boardId: string): Promise<IBoardSummary>;
  getBoardLinks?(boardId: string): Promise<IBoardLinkList>;
  getBoardShare?(boardId: string): Promise<{ token: string | null }>;
  setBoardShare?(
    boardId: string,
    enabled: boolean,
  ): Promise<{ token: string | null }>;
  listBoardVersions?(boardId: string): Promise<IBoardVersionList>;
  createBoardVersion?(boardId: string): Promise<void>;
  restoreBoardVersion?(boardId: string, versionId: string): Promise<void>;
  createBoard?(
    workspaceId: string,
    input: IBoardCreateInput,
  ): Promise<IBoardSummary>;
  renameBoard?(
    boardId: string,
    input: IBoardRenameInput,
  ): Promise<IBoardSummary>;
  archiveBoard?(boardId: string): Promise<void>;
  getBoardSnapshot?(boardId: string): Promise<{
    snapshot: IBoardSnapshot | null;
    rev: number;
  }>;
  saveBoardSnapshot?(
    boardId: string,
    snapshot: IBoardSnapshot,
    options?: { baseRev?: number; signal?: AbortSignal },
  ): Promise<IBoardSaveResult>;
  uploadBoardImage?(boardId: string, file: Blob): Promise<IBoardAsset>;
  uploadBoardThumbnail?(boardId: string, file: Blob): Promise<void>;
  subscribeBoard?(
    boardId: string,
    handlers: IShellBoardSubscriptionHandlers,
  ): {
    close(): void;
    sendCursor(x: number, y: number, editing?: string | null): void;
  };
  listBoardComments?(
    boardId: string,
    includeResolved?: boolean,
  ): Promise<{ threads: IBoardCommentThread[] }>;
  createBoardComment?(
    boardId: string,
    input: IBoardCommentCreate,
  ): Promise<{ thread: IBoardCommentThread }>;
  replyBoardComment?(
    boardId: string,
    threadId: string,
    input: IBoardCommentReply,
  ): Promise<{ message: unknown; thread: IBoardCommentThread }>;
  resolveBoardComment?(
    boardId: string,
    threadId: string,
    resolved: boolean,
  ): Promise<IBoardCommentThread>;
  deleteBoardComment?(boardId: string, threadId: string): Promise<void>;
  markBoardCommentRead?(boardId: string, threadId: string): Promise<void>;
  getProjectStyleGuide?(
    workspaceId: string,
    projectId: string,
  ): Promise<IProjectStyleGuideResponse>;
  listProjectStyleGuides?(workspaceId: string): Promise<IProjectStyleGuideList>;
  setProjectStyleGuide?(
    workspaceId: string,
    projectId: string,
    input: IProjectStyleGuideInput,
  ): Promise<IProjectStyleGuideResponse>;
  deleteProjectStyleGuide?(
    workspaceId: string,
    projectId: string,
  ): Promise<IProjectStyleGuideResponse>;
  getWorkspaceStyleGuide?(
    workspaceId: string,
  ): Promise<IWorkspaceStyleGuideResponse>;
  buildWorkspaceStyleGuideFromUrl?(
    workspaceId: string,
    input: IWorkspaceStyleGuideUrlInput,
  ): Promise<IWorkspaceStyleGuideBuildResponse>;
  setWorkspaceStyleGuide?(
    workspaceId: string,
    input: IWorkspaceStyleGuideInput,
  ): Promise<IWorkspaceStyleGuideResponse>;
  deleteWorkspaceStyleGuide?(
    workspaceId: string,
  ): Promise<IWorkspaceStyleGuideResponse>;
  getThreadStyleGuide?(threadId: string): Promise<IThreadStyleGuideResponse>;
  listWorkspaceSites?(workspaceId: string): Promise<ISiteList>;
  listThreadSites?(threadId: string): Promise<ISiteList>;
  createSite?(workspaceId: string, input: ISiteInput): Promise<{ site: ISite }>;
  updateSite?(
    siteId: string,
    input: ISiteUpdateInput,
  ): Promise<{ site: ISite }>;
  archiveSite?(siteId: string): Promise<void>;
  getResourceDetail?(
    workspaceId: string,
    resourceId: string,
  ): Promise<IResourceDetail>;
  updateWorkspaceResource?(
    workspaceId: string,
    resourceId: string,
    input: IUpdateResourceInput,
  ): Promise<IResource>;
  archiveWorkspaceResource?(
    workspaceId: string,
    resourceId: string,
  ): Promise<IResource>;
  linkThreadResource?(
    threadId: string,
    resourceId: string,
    access?: Partial<IResourceLinkAccess>,
  ): Promise<void>;
  unlinkThreadResource?(threadId: string, resourceId: string): Promise<void>;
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
    reason?: string,
  ): Promise<void>;
  subscribeWorkspace(
    workspaceId: string,
    onEvent: (event: IWorkspaceEvent) => void,
  ): () => void;
  subscribeAccount?(onEvent: (event: IAccountEvent) => void): () => void;
  subscribeThread(
    threadId: string,
    after: number,
    onEvent: (event: IThreadEvent) => void,
  ): () => void;
};
