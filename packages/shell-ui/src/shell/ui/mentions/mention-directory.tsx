import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type { ISite, ISkill } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import {
  buildMentionDirectory,
  findMentionTarget,
  type IMentionDirectory,
  type IMentionTarget,
} from "../../engine/mentions";

type ShellState = StateOf<typeof shell, "root">;

export type IMentionDirectoryValue = {
  directory: IMentionDirectory;
  resolve: (kind: string, id: string) => IMentionTarget | null;
};

const EMPTY: IMentionDirectoryValue = {
  directory: { people: [], resources: [], linked: [] },
  resolve: () => null,
};

const MentionDirectoryContext =
  React.createContext<IMentionDirectoryValue>(EMPTY);

export const useMentionDirectory = () =>
  React.useContext(MentionDirectoryContext);

const NO_SITES: ISite[] = [];
const NO_SKILLS: ISkill[] = [];

type IWorkspaceLoad<T> = { workspaceId: string; items: T[] } | null;

const useWorkspaceSites = (
  transport: IShellTransport,
  workspaceId: string | null,
) => {
  const [loaded, setLoaded] = React.useState<IWorkspaceLoad<ISite>>(null);
  React.useEffect(() => {
    const list = transport.listWorkspaceSites;
    if (!workspaceId || !list) return;
    let alive = true;
    list
      .call(transport, workspaceId)
      .then(next => {
        if (alive) setLoaded({ workspaceId, items: next.sites });
      })
      .catch(() => {
        if (alive) setLoaded({ workspaceId, items: [] });
      });
    return () => {
      alive = false;
    };
  }, [transport, workspaceId]);
  return loaded && loaded.workspaceId === workspaceId ? loaded.items : NO_SITES;
};

const useWorkspaceSkills = (
  transport: IShellTransport,
  workspaceId: string | null,
) => {
  const [loaded, setLoaded] = React.useState<IWorkspaceLoad<ISkill>>(null);
  React.useEffect(() => {
    const list = transport.listWorkspaceSkills;
    if (!workspaceId || !list) return;
    let alive = true;
    list
      .call(transport, workspaceId)
      .then(next => {
        if (alive) setLoaded({ workspaceId, items: next.skills });
      })
      .catch(() => {
        if (alive) setLoaded({ workspaceId, items: [] });
      });
    return () => {
      alive = false;
    };
  }, [transport, workspaceId]);
  return loaded && loaded.workspaceId === workspaceId
    ? loaded.items
    : NO_SKILLS;
};

export function MentionDirectoryProvider({
  state,
  transport,
  children,
}: {
  state: ShellState;
  transport: IShellTransport;
  children: React.ReactNode;
}) {
  const workspaceId = state.home?.workspace.id ?? null;
  const sites = useWorkspaceSites(transport, workspaceId);
  const skills = useWorkspaceSkills(transport, workspaceId);
  const collaborators = state.snapshot?.thread.collaborators;
  const resourceLinks = state.snapshot?.resourceLinks;
  const value = React.useMemo<IMentionDirectoryValue>(() => {
    const directory = buildMentionDirectory({
      home: state.home,
      meId: state.me?.user.id ?? null,
      collaborators: collaborators ?? [],
      sites,
      skills,
      resourceLinks: resourceLinks ?? [],
    });
    return {
      directory,
      resolve: (kind, id) => findMentionTarget(directory, kind, id),
    };
  }, [state.home, state.me, collaborators, sites, skills, resourceLinks]);
  return (
    <MentionDirectoryContext.Provider value={value}>
      {children}
    </MentionDirectoryContext.Provider>
  );
}
