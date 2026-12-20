import { definePrimitive } from "@ui-sdk/core";
import { createShellActions } from "./actions";
import {
  parseSidebarWidth,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_WIDTH_STORAGE_KEY,
} from "./engine/sidebar";
import {
  parseContextWidth,
  CONTEXT_DEFAULT_WIDTH,
  CONTEXT_WIDTH_STORAGE_KEY,
} from "./engine/context";
import {
  parseStudioWidth,
  STUDIO_DEFAULT_WIDTH,
  STUDIO_WIDTH_STORAGE_KEY,
} from "./engine/studio";
import {
  parseTerminalHeight,
  TERMINAL_DEFAULT_HEIGHT,
  TERMINAL_HEIGHT_STORAGE_KEY,
} from "./engine/terminal";
import type { IShellState } from "./model/types";

const storedSidebarWidth = () => {
  try {
    return parseSidebarWidth(
      globalThis.localStorage?.getItem(SIDEBAR_WIDTH_STORAGE_KEY),
    );
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
};

const storedContextWidth = () => {
  try {
    return parseContextWidth(
      globalThis.localStorage?.getItem(CONTEXT_WIDTH_STORAGE_KEY),
    );
  } catch {
    return CONTEXT_DEFAULT_WIDTH;
  }
};

const storedStudioWidth = () => {
  try {
    return parseStudioWidth(
      globalThis.localStorage?.getItem(STUDIO_WIDTH_STORAGE_KEY),
    );
  } catch {
    return STUDIO_DEFAULT_WIDTH;
  }
};

const storedTerminalHeight = () => {
  try {
    return parseTerminalHeight(
      globalThis.localStorage?.getItem(TERMINAL_HEIGHT_STORAGE_KEY),
    );
  } catch {
    return TERMINAL_DEFAULT_HEIGHT;
  }
};

const initialState = (): IShellState => ({
  me: null,
  home: null,
  snapshot: null,
  activeAccountId: null,
  activeNav: "inbox",
  activeThreadId: null,
  sidebarOpen: false,
  sidebarCollapsed: false,
  sidebarWidth: storedSidebarWidth(),
  contextOpen: false,
  contextWidth: storedContextWidth(),
  studioWidth: storedStudioWidth(),
  studioOpen: false,
  studioArtifactId: null,
  terminalOpen: false,
  terminalHeight: storedTerminalHeight(),
  terminalSandboxId: null,
  studioBoardId: null,
  commentsRevision: 0,
  teamRevision: 0,
  composer: "",
  inviteOpen: false,
  inviteThreadId: null,
  inviteThreadTitle: null,
  newThreadOpen: false,
  newThreadProjectId: null,
  newThreadPurpose: null,
  newAccountOpen: false,
  pendingThreadIntent: null,
  focusComposerThreadId: null,
  setupRevision: 0,
  loading: true,
  signedOut: false,
  error: null,
});

export const shell = definePrimitive({
  name: "shell",
  state: initialState,
  agent: { actions: [] },
  api: context => {
    const get = () => context.store.get();
    const set = (patch: Partial<IShellState>) => {
      context.store.set(patch);
    };
    return createShellActions(get, set);
  },
  slots: slot => ({
    root: slot({
      state: state => state,
      attrs: state => ({
        "data-shell-view": state.activeNav,
        "data-shell-principal":
          state.me?.isPrincipal && state.home?.role === "principal"
            ? "true"
            : "false",
      }),
    }),
    sidebar: slot({
      attrs: state => ({
        "data-open": state.sidebarOpen ? "" : undefined,
        "data-collapsed": state.sidebarCollapsed ? "" : undefined,
      }),
    }),
    main: slot({
      attrs: state => ({
        "data-view": state.activeNav,
      }),
    }),
    context: slot({
      attrs: state => ({
        "data-open": state.contextOpen ? "" : undefined,
      }),
    }),
  }),
});
