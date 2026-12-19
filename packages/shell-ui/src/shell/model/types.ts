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
  | "settings";

export type IShellState = {
  me: IMeResponse | null;
  home: IWorkspaceHome | null;
  snapshot: IThreadSnapshot | null;
  activeWorkspaceId: string | null;
  activeNav: IShellNav;
  activeThreadId: string | null;
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  contextOpen: boolean;
  contextCollapsed: boolean;
  contextWidth: number;
  studioWidth: number;
  studioOpen: boolean;
  studioArtifactId: string | null;
  commentsRevision: number;
  teamRevision: number;
  composer: string;
  inviteOpen: boolean;
  newThreadOpen: boolean;
  newWorkspaceOpen: boolean;
  loading: boolean;
  signedOut: boolean;
  error: string | null;
};

export type IShellHydrateInput = {
  me: IMeResponse;
  home: IWorkspaceHome;
};
