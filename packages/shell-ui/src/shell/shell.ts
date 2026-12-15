import { definePrimitive } from "@ui-sdk/core";
import { createShellActions } from "./actions";
import type { IShellState } from "./model/types";

const initialState = (): IShellState => ({
  me: null,
  home: null,
  snapshot: null,
  activeWorkspaceId: null,
  activeNav: "inbox",
  activeThreadId: null,
  sidebarOpen: false,
  contextOpen: false,
  composer: "",
  inviteOpen: false,
  loading: true,
  error: null,
});

export const shell = definePrimitive({
  name: "shell",
  state: initialState,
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
