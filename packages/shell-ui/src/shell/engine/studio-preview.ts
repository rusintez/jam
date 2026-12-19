import type { IThreadEvent } from "@uikit/shell-api/contracts";
import { parseShellRoute } from "./routes";

export type IStudioTarget = { artifactId: string; versionId?: string };

export const studioTargetFromUrl = (href: string): IStudioTarget | null => {
  if (!href.startsWith("https://preview.breezy.zsx.app/p/")) return null;
  const url = new URL(href);
  const match = /^\/p\/(art-[\w-]+)\/(ver-[\w-]+)\/.+/.exec(url.pathname);
  return match ? { artifactId: match[1]!, versionId: match[2]! } : null;
};

export const studioSearch = (search: string, target: IStudioTarget) => {
  const params = new URLSearchParams(search);
  params.delete("studio");
  params.set("artifact", target.artifactId);
  if (target.versionId) params.set("studioVersion", target.versionId);
  else params.delete("studioVersion");
  return `?${params}`;
};

export const publicationThread = (
  pathname: string,
  workspaceId: string | null,
  cosThreadId?: string | null,
) => {
  const route = parseShellRoute(pathname);
  if (!route || route.workspaceId !== workspaceId) return null;
  return route.view === "cos" ? cosThreadId : route.threadId;
};

export const publicationTarget = (
  event: IThreadEvent,
  userId: string | undefined,
  threadId: string | null | undefined,
): IStudioTarget | null => {
  if (event.type !== "message.created" || !userId) return null;
  const { message } = event;
  if (message.authorKind !== "agent" || message.threadId !== threadId)
    return null;
  for (const part of message.parts) {
    if (part.type === "artifact" && part.studioUserId === userId) {
      return { artifactId: part.id };
    }
  }
  return null;
};
