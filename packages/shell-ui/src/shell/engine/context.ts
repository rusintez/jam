import type {
  ISandboxSummary,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";

export const CONTEXT_MIN_WIDTH = 240;
export const CONTEXT_MAX_WIDTH = 480;
export const CONTEXT_DEFAULT_WIDTH = 292;
export const CONTEXT_WIDTH_STORAGE_KEY = "shell-context-width";

export const CONTEXT_MENU_COLLISION_AVOIDANCE = {
  side: "none",
  align: "none",
  fallbackAxisSide: "none",
} as const;

export const clampContextWidth = (width: number) => {
  const rounded = Number.isFinite(width)
    ? Math.round(width)
    : CONTEXT_DEFAULT_WIDTH;
  return Math.min(CONTEXT_MAX_WIDTH, Math.max(CONTEXT_MIN_WIDTH, rounded));
};

export const parseContextWidth = (value: string | null | undefined): number => {
  if (!value) return CONTEXT_DEFAULT_WIDTH;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? clampContextWidth(parsed)
    : CONTEXT_DEFAULT_WIDTH;
};

export const splitThreadResourceLinks = (
  links: readonly IThreadResourceLink[],
) => {
  const workspaces: IThreadResourceLink[] = [];
  const assets: IThreadResourceLink[] = [];
  for (const link of links) {
    if (link.kind === "sandbox") workspaces.push(link);
    else assets.push(link);
  }
  return { workspaces, assets };
};

const RESOURCE_KIND_LABELS: Record<string, string> = {
  jam_board: "Board",
  connector: "Connector",
  computer: "Computer",
  sandbox: "Workspace",
  file: "File",
  site: "Site",
  design: "Design",
  mailbox: "Mailbox",
  vault: "Vault",
  secret: "Secret",
  skill: "Skill",
  other: "Resource",
};

export const contextResourceKindLabel = (kind: string) =>
  RESOURCE_KIND_LABELS[kind] ?? kind.replaceAll("_", " ");

export const availableWorkspaceSandboxes = (
  links: readonly IThreadResourceLink[],
  sandboxes: readonly ISandboxSummary[],
) => {
  const linkedIds = new Set(
    links.filter(link => link.kind === "sandbox").map(link => link.resourceId),
  );
  return sandboxes.filter(sandbox => !linkedIds.has(sandbox.id));
};
