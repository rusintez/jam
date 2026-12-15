import type {
  IMeResponse,
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export type IShellNav = "inbox" | "cos" | "library" | "thread";

export type IShellMenu = "workspace" | "account" | "invite" | null;

export type IShellState = {
  me: IMeResponse | null;
  home: IWorkspaceHome | null;
  snapshot: IThreadSnapshot | null;
  activeWorkspaceId: string | null;
  activeNav: IShellNav;
  activeThreadId: string | null;
  sidebarOpen: boolean;
  contextOpen: boolean;
  composer: string;
  menu: IShellMenu;
  inviteOpen: boolean;
  loading: boolean;
  error: string | null;
};

export type IShellHydrateInput = {
  me: IMeResponse;
  home: IWorkspaceHome;
};
