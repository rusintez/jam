import type { IShellNavItem } from "./permissions";

export type IShellRouteView =
  | "inbox"
  | "cos"
  | "library"
  | "drive"
  | "thread"
  | "thread-settings"
  | "settings";

export type IShellRoute = {
  accountId: string;
  view: IShellRouteView;
  threadId: string | null;
  studioOpen: boolean;
  studioArtifactId: string | null;
  studioBoardId: string | null;
};

const enc = (value: string) => encodeURIComponent(value);

export const accountInboxPath = (accountId: string) =>
  `/a/${enc(accountId)}/inbox`;

export const accountCosPath = (accountId: string) => `/a/${enc(accountId)}/cos`;

export const accountLibraryPath = (accountId: string) =>
  `/a/${enc(accountId)}/library`;

export const accountDrivePath = (accountId: string) =>
  `/a/${enc(accountId)}/drive`;

export const accountSettingsPath = (accountId: string) =>
  `/a/${enc(accountId)}/settings`;

export const accountSectionPath = (
  accountId: string,
  nav: Exclude<IShellNavItem, "cos">,
) => `/a/${enc(accountId)}/${nav}`;

export const accountThreadSettingsPath = (
  accountId: string,
  threadId: string,
) => `/a/${enc(accountId)}/threads/${enc(threadId)}/settings`;

export const accountThreadPath = (
  accountId: string,
  threadId: string,
  options?: {
    studio?: boolean;
    artifactId?: string | null;
    boardId?: string | null;
  },
) => {
  const base = `/a/${enc(accountId)}/threads/${enc(threadId)}`;
  const params = new URLSearchParams();
  if (options?.artifactId) params.set("artifact", options.artifactId);
  else if (options?.boardId) params.set("board", options.boardId);
  else if (options?.studio) params.set("studio", "1");
  const query = params.toString();
  return query ? `${base}?${query}` : base;
};

export const threadPermalink = (
  origin: string,
  accountId: string,
  threadId: string,
) => `${origin.replace(/\/+$/, "")}${accountThreadPath(accountId, threadId)}`;

export const accountPathForNav = (accountId: string, nav: IShellNavItem) =>
  nav === "cos"
    ? accountCosPath(accountId)
    : accountSectionPath(accountId, nav);

export const googleAuthStartPath = (pathname: string, search: string) => {
  const next = `${pathname}${search}`;
  const safe =
    next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/api/")
      ? next
      : "/";
  return `/api/auth/google/start?next=${encodeURIComponent(safe)}`;
};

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
  const boardId = params.get("board") || null;
  return {
    studioOpen:
      params.get("studio") === "1" || Boolean(artifactId) || Boolean(boardId),
    studioArtifactId: artifactId,
    studioBoardId: boardId,
  };
};

const SECTION_VIEWS: Record<string, IShellRouteView> = {
  inbox: "inbox",
  library: "library",
  drive: "drive",
  settings: "settings",
};

const parseSectionRoute = (
  accountId: string,
  parts: string[],
  search: string,
): IShellRoute | null => {
  const studio = studioFromSearch(search);
  const section = parts[2];
  if (!section) {
    return { accountId, view: "inbox", threadId: null, ...studio };
  }
  const view = SECTION_VIEWS[section];
  if (view) {
    return { accountId, view, threadId: null, ...studio };
  }
  if (section === "cos") {
    return { accountId, view: "cos", threadId: null, ...studio };
  }
  if (section === "threads" && parts[3]) {
    return {
      accountId,
      view: parts[4] === "settings" ? "thread-settings" : "thread",
      threadId: parts[3],
      ...studio,
    };
  }
  return null;
};

export const parseShellRoute = (
  pathname: string,
  search = "",
): IShellRoute | null => {
  const parts = decodeSegments(pathname);
  if (parts[0] !== "a" || !parts[1]) return null;
  return parseSectionRoute(parts[1], parts, search);
};
export const legacyDeepLinkPath = (
  search: string,
  fallbackAccountId: string,
) => {
  const params = new URLSearchParams(search);
  const accountId =
    params.get("account") || params.get("workspace") || fallbackAccountId;
  const threadId = params.get("thread");
  return threadId
    ? accountThreadPath(accountId, threadId)
    : accountInboxPath(accountId);
};

export const removeStudioSearch = (search: string) => {
  const params = new URLSearchParams(search);
  params.delete("artifact");
  params.delete("board");
  params.delete("studio");
  params.delete("studioVersion");
  params.delete("comment");
  const query = params.toString();
  return query ? `?${query}` : "";
};
