import type { IShellNavItem } from "./permissions";

export type IShellRouteView =
  | "inbox"
  | "cos"
  | "library"
  | "drive"
  | "thread"
  | "settings";

export type IShellRoute = {
  workspaceId: string;
  view: IShellRouteView;
  threadId: string | null;
  studioOpen: boolean;
  studioArtifactId: string | null;
};

const enc = (value: string) => encodeURIComponent(value);

export const workspaceInboxPath = (workspaceId: string) =>
  `/w/${enc(workspaceId)}/inbox`;

export const workspaceCosPath = (workspaceId: string) =>
  `/w/${enc(workspaceId)}/cos`;

export const workspaceLibraryPath = (workspaceId: string) =>
  `/w/${enc(workspaceId)}/library`;

export const workspaceDrivePath = (workspaceId: string) =>
  `/w/${enc(workspaceId)}/drive`;

export const workspaceSettingsPath = (workspaceId: string) =>
  `/w/${enc(workspaceId)}/settings`;

export const workspaceSectionPath = (
  workspaceId: string,
  nav: Exclude<IShellNavItem, "cos">,
) => `/w/${enc(workspaceId)}/${nav}`;

export const workspaceThreadPath = (
  workspaceId: string,
  threadId: string,
  options?: { studio?: boolean; artifactId?: string | null },
) => {
  const base = `/w/${enc(workspaceId)}/threads/${enc(threadId)}`;
  const params = new URLSearchParams();
  if (options?.artifactId) params.set("artifact", options.artifactId);
  else if (options?.studio) params.set("studio", "1");
  const query = params.toString();
  return query ? `${base}?${query}` : base;
};

export const threadPermalink = (
  origin: string,
  workspaceId: string,
  threadId: string,
) =>
  `${origin.replace(/\/+$/, "")}${workspaceThreadPath(workspaceId, threadId)}`;

export const workspacePathForNav = (workspaceId: string, nav: IShellNavItem) =>
  nav === "cos"
    ? workspaceCosPath(workspaceId)
    : workspaceSectionPath(workspaceId, nav);

const decodeSegments = (pathname: string) =>
  pathname
    .split("/")
    .filter(Boolean)
    .map(part => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });

const studioFromSearch = (search: string) => {
  const params = new URLSearchParams(search);
  const artifactId = params.get("artifact") || null;
  return {
    studioOpen: params.get("studio") === "1" || Boolean(artifactId),
    studioArtifactId: artifactId,
  };
};

const SECTION_VIEWS: Record<string, IShellRouteView> = {
  inbox: "inbox",
  library: "library",
  drive: "drive",
  settings: "settings",
};

const parseSectionRoute = (
  workspaceId: string,
  parts: string[],
  search: string,
): IShellRoute | null => {
  const studio = studioFromSearch(search);
  const section = parts[2];
  if (!section) {
    return { workspaceId, view: "inbox", threadId: null, ...studio };
  }
  const view = SECTION_VIEWS[section];
  if (view) {
    return { workspaceId, view, threadId: null, ...studio };
  }
  if (section === "cos") {
    return { workspaceId, view: "cos", threadId: null, ...studio };
  }
  if (section === "threads" && parts[3]) {
    return { workspaceId, view: "thread", threadId: parts[3], ...studio };
  }
  return null;
};

export const parseShellRoute = (
  pathname: string,
  search = "",
): IShellRoute | null => {
  const parts = decodeSegments(pathname);
  if (parts[0] !== "w" || !parts[1]) return null;
  return parseSectionRoute(parts[1], parts, search);
};
export const legacyDeepLinkPath = (
  search: string,
  fallbackWorkspaceId: string,
) => {
  const params = new URLSearchParams(search);
  const workspaceId = params.get("workspace") || fallbackWorkspaceId;
  const threadId = params.get("thread");
  return threadId
    ? workspaceThreadPath(workspaceId, threadId)
    : workspaceInboxPath(workspaceId);
};

export const removeStudioSearch = (search: string) => {
  const params = new URLSearchParams(search);
  params.delete("artifact");
  params.delete("studio");
  params.delete("studioVersion");
  const query = params.toString();
  return query ? `?${query}` : "";
};
