import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { shell } from "../shell";
import { resolveWorkspace } from "../engine/workspaces";
import { authStatusOf } from "../transport/http";
import type { IShellTransport } from "../transport/types";
import { SIDEBAR_WIDTH_STORAGE_KEY } from "../engine/sidebar";
import { CONTEXT_WIDTH_STORAGE_KEY } from "../engine/context";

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

const deepLinkParams = () => {
  if (typeof globalThis.location === "undefined") {
    return { workspaceId: null, threadId: null };
  }
  const params = new URLSearchParams(globalThis.location.search);
  return {
    workspaceId: params.get("workspace"),
    threadId: params.get("thread"),
  };
};

const loadShell = async (
  transport: IShellTransport,
  api: ShellApi,
  isAlive: () => boolean,
) => {
  const me = await transport.getMe();
  const deep = deepLinkParams();
  const workspace = resolveWorkspace(me.workspaces, deep.workspaceId);
  if (!workspace) throw new Error("No accessible workspace");
  const home = await transport.listWorkspace(workspace.id);
  if (!isAlive()) return;
  api.hydrate({ me, home });
  if (
    deep.threadId &&
    home.threads.some(thread => thread.id === deep.threadId)
  ) {
    api.openThread(deep.threadId);
  }
  if (deep.threadId || deep.workspaceId) {
    globalThis.history?.replaceState({}, "", globalThis.location.pathname);
  }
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

export const useThreadSnapshot = (
  transport: IShellTransport,
  api: ShellApi,
  threadId: string | null,
) => {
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
        unsubscribe = transport.subscribeThread(
          threadId,
          snapshot.seq,
          event => {
            if (alive) api.applyThreadEvent(event);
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

export const useShellUiEffects = (
  sidebarWidth: number,
  contextWidth: number,
) => {
  useDocumentTitle();
  React.useEffect(() => {
    try {
      globalThis.localStorage?.setItem(
        SIDEBAR_WIDTH_STORAGE_KEY,
        String(sidebarWidth),
      );
      globalThis.localStorage?.setItem(
        CONTEXT_WIDTH_STORAGE_KEY,
        String(contextWidth),
      );
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [sidebarWidth, contextWidth]);
};
