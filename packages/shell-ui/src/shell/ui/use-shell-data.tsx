import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { IThreadEvent } from "@uikit/shell-api/contracts";
import type { IShellViewState } from "./shell-view-context";
import {
  publicationTarget,
  publicationThread,
  studioSearch,
} from "../engine/studio-preview";
import type { TypesOf } from "@ui-sdk/core";
import { shell } from "../shell";
import { resolveWorkspace } from "../engine/workspaces";
import { authStatusOf } from "../transport/http";
import type { IShellTransport } from "../transport/types";
import { SIDEBAR_WIDTH_STORAGE_KEY } from "../engine/sidebar";
import { CONTEXT_WIDTH_STORAGE_KEY } from "../engine/context";
import { STUDIO_WIDTH_STORAGE_KEY } from "../engine/studio";

type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

export const useDocumentTitle = () => {
  React.useEffect(() => {
    const previous = document.title;
    document.title = "Shell — multiplayer AI workspace";
    return () => {
      document.title = previous;
    };
  }, []);
};

const loadShell = async (
  transport: IShellTransport,
  api: ShellApi,
  isAlive: () => boolean,
) => {
  const me = await transport.getMe();
  const workspace = resolveWorkspace(me.workspaces, null);
  if (!workspace) throw new Error("No accessible workspace");
  const home = await transport.listWorkspace(workspace.id);
  if (!isAlive()) return;
  api.hydrate({ me, home });
};
export const useBootstrapShell = (
  transport: IShellTransport,
  api: ShellApi,
) => {
  React.useEffect(() => {
    let alive = true;
    api.setLoading(true);
    void loadShell(transport, api, () => alive).catch(error => {
      if (!alive) return;
      if (authStatusOf(error) === 401) api.setSignedOut();
      else api.setError(errorText(error));
    });
    return () => {
      alive = false;
    };
  }, [api, transport]);
};

export const useWorkspaceHome = (
  transport: IShellTransport,
  api: ShellApi,
  requestedWorkspaceId: string | null,
  currentWorkspaceId: string | null,
) => {
  React.useEffect(() => {
    if (!requestedWorkspaceId || requestedWorkspaceId === currentWorkspaceId) {
      return;
    }
    let alive = true;
    void transport
      .listWorkspace(requestedWorkspaceId)
      .then(home => {
        if (alive) api.setHome(home);
      })
      .catch(error => {
        if (alive) api.setError(errorText(error));
      });
    return () => {
      alive = false;
    };
  }, [api, currentWorkspaceId, requestedWorkspaceId, transport]);
};

export const useAccountEvents = (transport: IShellTransport, api: ShellApi) => {
  React.useEffect(() => {
    if (!transport.subscribeAccount) return;
    return transport.subscribeAccount(event => {
      if (event.type !== "account.refresh") return;
      void transport
        .getMe()
        .then(me => api.setMe(me))
        .catch(() => undefined);
    });
  }, [api, transport]);
};

export const useWorkspaceEvents = (
  transport: IShellTransport,
  api: ShellApi,
  workspaceId: string | null,
) => {
  React.useEffect(() => {
    if (!workspaceId) return;
    return transport.subscribeWorkspace(workspaceId, event => {
      if (event.type === "workspace.refresh") {
        void transport
          .listWorkspace(workspaceId)
          .then(home => api.setHome(home))
          .catch(() => undefined);
        return;
      }
      api.applyWorkspaceEvent(event);
    });
  }, [api, transport, workspaceId]);
};

const useStudioPublication = (state: IShellViewState) => {
  const location = useLocation();
  const navigate = useNavigate();
  return (event: IThreadEvent) => {
    if (event.type !== "message.created") return;
    const threadId = publicationThread(
      location.pathname,
      state.activeWorkspaceId,
      state.home?.cosThreadId,
    );
    const target = publicationTarget(event, state.me?.user.id, threadId);
    if (!target) return;
    const search = studioSearch(location.search, target);
    if (search !== location.search) {
      navigate({ pathname: location.pathname, search }, { replace: true });
    }
  };
};

export const useThreadSnapshot = (
  transport: IShellTransport,
  api: ShellApi,
  state: IShellViewState,
) => {
  const threadId = state.activeThreadId;
  const showPublication = useStudioPublication(state);
  const onPublication = React.useEffectEvent(showPublication);
  React.useEffect(() => {
    if (!threadId) return;
    let alive = true;
    let unsubscribe: () => void = () => undefined;
    api.setLoading(true);
    void transport
      .getThreadSnapshot(threadId)
      .then(snapshot => {
        if (!alive) return;
        api.setSnapshot(snapshot);
        let lastSeq = snapshot.seq;
        unsubscribe = transport.subscribeThread(
          threadId,
          snapshot.seq,
          event => {
            if (!alive) return;
            api.applyThreadEvent(event);
            if (event.seq <= lastSeq) return;
            lastSeq = event.seq;
            onPublication(event);
          },
        );
      })
      .catch(error => {
        if (alive) api.setError(errorText(error));
      });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [api, threadId, transport]);
};

const isTypingElement = () => {
  const active = document.activeElement;
  return (
    active instanceof HTMLElement &&
    (active.tagName === "TEXTAREA" || active.tagName === "INPUT")
  );
};

const keyboardVisible = () => {
  const viewport = globalThis.visualViewport;
  if (!viewport) return false;
  return globalThis.innerHeight - viewport.height > 100;
};

const syncViewportHeight = (root: HTMLElement) => {
  const viewport = globalThis.visualViewport;
  const height = viewport?.height ?? globalThis.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  root.style.setProperty("--shell-vh", `${Math.round(height)}px`);
  root.style.setProperty("--shell-vv-top", `${Math.round(top)}px`);
};

export const useShellViewport = () => {
  React.useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      syncViewportHeight(root);
      const coarse =
        globalThis.matchMedia?.("(pointer: coarse)")?.matches ?? false;
      const open = isTypingElement() && (coarse || keyboardVisible());
      root.dataset.keyboard = open ? "open" : "";
    };
    update();
    globalThis.addEventListener("resize", update);
    globalThis.addEventListener("scroll", update);
    globalThis.addEventListener("orientationchange", update);
    globalThis.visualViewport?.addEventListener("resize", update);
    globalThis.visualViewport?.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      globalThis.removeEventListener("resize", update);
      globalThis.removeEventListener("scroll", update);
      globalThis.removeEventListener("orientationchange", update);
      globalThis.visualViewport?.removeEventListener("resize", update);
      globalThis.visualViewport?.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      root.style.removeProperty("--shell-vh");
      root.style.removeProperty("--shell-vv-top");
      delete root.dataset.keyboard;
    };
  }, []);
};
export const useShellUiEffects = (state: {
  sidebarWidth: number;
  contextWidth: number;
  studioWidth: number;
}) => {
  useDocumentTitle();
  React.useEffect(() => {
    try {
      globalThis.localStorage?.setItem(
        SIDEBAR_WIDTH_STORAGE_KEY,
        String(state.sidebarWidth),
      );
      globalThis.localStorage?.setItem(
        CONTEXT_WIDTH_STORAGE_KEY,
        String(state.contextWidth),
      );
      globalThis.localStorage?.setItem(
        STUDIO_WIDTH_STORAGE_KEY,
        String(state.studioWidth),
      );
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [state.sidebarWidth, state.contextWidth, state.studioWidth]);
};
