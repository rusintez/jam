import * as React from "react";
import type {
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load shared threads.";

type ISharedHomeLoad =
  | { id: string; home: IWorkspaceHome; error: null }
  | { id: string; home: null; error: string };

type ISharedHomesState = {
  homes: Readonly<Record<string, IWorkspaceHome>>;
  errors: Readonly<Record<string, string>>;
};

const loadWorkspaceHome = async (
  transport: IShellTransport,
  id: string,
): Promise<ISharedHomeLoad> => {
  try {
    return { id, home: await transport.listWorkspace(id), error: null };
  } catch (error) {
    return { id, home: null, error: errorText(error) };
  }
};

const mergeSharedHomes = (
  previous: ISharedHomesState,
  results: readonly ISharedHomeLoad[],
): ISharedHomesState => {
  const homes = { ...previous.homes };
  const errors = { ...previous.errors };
  for (const result of results) {
    if (result.home) {
      homes[result.id] = result.home;
      delete errors[result.id];
    } else {
      errors[result.id] = result.error;
    }
  }
  return { homes, errors };
};

export const activeMemberWorkspaceId = (home: IWorkspaceHome | null) =>
  home?.role === "member" ? home.workspace.id : null;

export const useSharedHomes = (
  workspaces: readonly IWorkspaceSummary[],
  activeHome: IWorkspaceHome | null,
  transport?: IShellTransport,
  enabled = true,
) => {
  const [state, setState] = React.useState<ISharedHomesState>({
    homes: {},
    errors: {},
  });
  const activeId = activeMemberWorkspaceId(activeHome);
  const pendingKey = workspaces
    .filter(workspace => workspace.id !== activeId)
    .map(workspace => workspace.id)
    .join(",");
  React.useEffect(() => {
    if (!enabled || !transport || !pendingKey) return;
    let alive = true;
    const ids = pendingKey.split(",");
    void Promise.all(ids.map(id => loadWorkspaceHome(transport, id))).then(
      results => {
        if (alive) setState(previous => mergeSharedHomes(previous, results));
      },
    );
    return () => {
      alive = false;
    };
  }, [enabled, pendingKey, transport]);
  return {
    homeFor: (workspaceId: string) =>
      workspaceId === activeId
        ? activeHome
        : (state.homes[workspaceId] ?? null),
    errorFor: (workspaceId: string) => state.errors[workspaceId] ?? null,
  };
};
