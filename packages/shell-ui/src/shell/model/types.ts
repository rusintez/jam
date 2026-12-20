import type {
  IMeResponse,
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export type IShellNav =
  | "inbox"
  | "cos"
  | "library"
  | "drive"
  | "thread"
  | "thread-settings"
  | "settings";

export type ISetupThreadPurpose = "thread" | "invite";

export type IInviteTarget = { id: string; title: string };

export type IThreadIntent = {
  threadId: string;
  context?: boolean;
  invite?: IInviteTarget;
};

export type IShellState = {
  me: IMeResponse | null;
  home: IWorkspaceHome | null;
  snapshot: IThreadSnapshot | null;
  activeAccountId: string | null;
  activeNav: IShellNav;
  activeThreadId: string | null;
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  contextOpen: boolean;
  contextWidth: number;
  studioWidth: number;
  studioOpen: boolean;
  studioArtifactId: string | null;
  terminalOpen: boolean;
  terminalHeight: number;
  terminalSandboxId: string | null;
  studioBoardId: string | null;
  commentsRevision: number;
  teamRevision: number;
  composer: string;
  inviteOpen: boolean;
  inviteThreadId: string | null;
  inviteThreadTitle: string | null;
  newThreadOpen: boolean;
  newThreadProjectId: string | null;
  newThreadPurpose: ISetupThreadPurpose | null;
  newAccountOpen: boolean;
  pendingThreadIntent: IThreadIntent | null;
  focusComposerThreadId: string | null;
  setupRevision: number;
  loading: boolean;
  signedOut: boolean;
  error: string | null;
};

export type IShellHydrateInput = {
  me: IMeResponse;
  home: IWorkspaceHome;
};
