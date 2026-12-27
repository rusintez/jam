import type {
  ICollaborator,
  IMentionKind,
  IMentionPart,
  ISite,
  ISkill,
  IThreadResourceLink,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { accountLibraryPath } from "./routes";

export type IMentionTarget = {
  kind: IMentionKind;
  id: string;
  label: string;
  /** Live URL for site mentions; opens a new tab. */
  url?: string;
};

export type IMentionGroup = {
  label: string;
  items: readonly IMentionTarget[];
};

export type IMentionDirectory = {
  people: readonly IMentionTarget[];
  resources: readonly IMentionTarget[];
  linked: readonly IMentionTarget[];
};

export type IMentionDestination = {
  href: string;
  external: boolean;
};

export const MENTION_KIND_LABELS: Record<IMentionKind, string> = {
  user: "Teammate",
  site: "Site",
  design: "Design",
  jam_board: "Board",
  file: "File",
  skill: "Skill",
  connector: "Connector",
  mailbox: "Mailbox",
  sandbox: "Workspace",
  computer: "Other",
  other: "Other",
};

/** Library groups in picker order. */
export const MENTION_GROUPS: ReadonlyArray<{
  label: string;
  kinds: readonly IMentionKind[];
}> = [
  { label: "Sites", kinds: ["site"] },
  { label: "Designs", kinds: ["design"] },
  { label: "Boards", kinds: ["jam_board"] },
  { label: "Files", kinds: ["file"] },
  { label: "Skills", kinds: ["skill"] },
  { label: "Connectors", kinds: ["connector"] },
  { label: "Mailboxes", kinds: ["mailbox"] },
  { label: "Workspaces", kinds: ["sandbox"] },
  { label: "Other", kinds: ["computer", "other"] },
];

const RESOURCE_KINDS: readonly IMentionKind[] = [
  "design",
  "jam_board",
  "file",
  "connector",
  "mailbox",
  "other",
  "computer",
];

const LIBRARY_CATEGORIES: Partial<Record<IMentionKind, string>> = {
  design: "designs",
  jam_board: "boards",
  file: "files",
  skill: "skills",
  connector: "connectors",
  mailbox: "mailboxes",
  other: "other",
  computer: "other",
};

export const isMentionableKind = (kind: string): kind is IMentionKind =>
  Object.prototype.hasOwnProperty.call(MENTION_KIND_LABELS, kind);

export const mentionKindLabel = (kind: string) =>
  isMentionableKind(kind) ? MENTION_KIND_LABELS[kind] : "Resource";

export const mentionKey = (kind: string, id: string) => `${kind}:${id}`;

export const mentionPartOf = (target: IMentionTarget): IMentionPart => ({
  type: "mention",
  kind: target.kind,
  id: target.id,
  label: target.label.slice(0, 160),
});

/** Lower is better: prefix match, substring match, then kind-label match. */
export const mentionScore = (
  target: IMentionTarget,
  query: string,
): number | null => {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const label = target.label.toLowerCase();
  const index = label.indexOf(q);
  if (index === 0) return 0;
  if (index > 0) return 1 + index / 1000;
  const kindLabel = MENTION_KIND_LABELS[target.kind].toLowerCase();
  const kindIndex = kindLabel.indexOf(q);
  if (kindIndex === 0) return 2;
  if (kindIndex > 0) return 3;
  return null;
};

const sortTargets = (
  targets: readonly IMentionTarget[],
  query: string,
): IMentionTarget[] =>
  targets
    .map((target, index) => ({
      target,
      index,
      score: mentionScore(target, query),
    }))
    .filter(entry => entry.score !== null)
    .toSorted(
      (a, b) =>
        (a.score ?? 0) - (b.score ?? 0) ||
        a.target.label.localeCompare(b.target.label) ||
        a.index - b.index,
    )
    .map(entry => entry.target);

export const filterMentionGroups = (input: {
  query: string;
  directory: IMentionDirectory;
}): IMentionGroup[] => {
  const groups: IMentionGroup[] = [];
  const push = (label: string, items: IMentionTarget[]) => {
    if (items.length > 0) groups.push({ label, items });
  };
  push(
    "People in this thread",
    sortTargets(input.directory.people, input.query),
  );
  push("In this thread", sortTargets(input.directory.linked, input.query));
  const linkedKeys = new Set(
    input.directory.linked.map(target => mentionKey(target.kind, target.id)),
  );
  for (const group of MENTION_GROUPS) {
    const items = input.directory.resources.filter(
      target =>
        group.kinds.includes(target.kind) &&
        !linkedKeys.has(mentionKey(target.kind, target.id)),
    );
    push(group.label, sortTargets(items, input.query));
  }
  return groups;
};

export const flattenMentionGroups = (
  groups: readonly IMentionGroup[],
): IMentionTarget[] => groups.flatMap(group => [...group.items]);

const libraryDeepLink = (
  accountId: string,
  kind: IMentionKind,
  id: string,
): IMentionDestination | null => {
  const base = accountLibraryPath(accountId);
  if (kind === "sandbox") {
    return {
      href: `${base}?workspace=${encodeURIComponent(id)}`,
      external: false,
    };
  }
  const category = LIBRARY_CATEGORIES[kind];
  if (!category) return null;
  const params = new URLSearchParams({ category });
  if (kind === "jam_board") params.set("board", id);
  else if (kind === "skill") params.set("skill", id);
  else params.set("resource", id);
  return { href: `${base}?${params.toString()}`, external: false };
};

export const mentionDestination = (
  accountId: string,
  target: { kind: IMentionKind; id: string; url?: string },
): IMentionDestination | null => {
  if (target.kind === "user") return null;
  if (target.kind === "site") {
    return target.url ? { href: target.url, external: true } : null;
  }
  return libraryDeepLink(accountId, target.kind, target.id);
};

const targetFromResource = (
  resource: NonNullable<IWorkspaceHome["resources"]>[number],
): IMentionTarget => ({
  kind: resource.kind as IMentionKind,
  id: resource.id,
  label: resource.name,
});

const targetFromLink = (link: IThreadResourceLink): IMentionTarget => ({
  kind: link.kind as IMentionKind,
  id: link.resourceId,
  label: link.name,
});

const uniqueTargets = (targets: IMentionTarget[]): IMentionTarget[] => {
  const seen = new Set<string>();
  return targets.filter(target => {
    const key = mentionKey(target.kind, target.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Mentionable people and resources, mirroring what Library exposes. */
export const buildMentionDirectory = (input: {
  home: IWorkspaceHome | null | undefined;
  meId: string | null | undefined;
  collaborators: readonly ICollaborator[];
  sites: readonly ISite[];
  skills: readonly ISkill[];
  resourceLinks: readonly IThreadResourceLink[];
}): IMentionDirectory => {
  const people = input.collaborators
    .filter(collaborator => collaborator.userId !== input.meId)
    .map(collaborator => ({
      kind: "user" as const,
      id: collaborator.userId,
      label: collaborator.name || "Teammate",
    }));
  const fromHome = (input.home?.resources ?? []).filter(resource =>
    RESOURCE_KINDS.includes(resource.kind as IMentionKind),
  );
  const resources = uniqueTargets([
    ...input.sites.map(site => ({
      kind: "site" as const,
      id: site.id,
      label: site.title,
      url: site.url,
    })),
    ...fromHome.map(targetFromResource),
    ...input.skills
      .filter(skill => !skill.builtIn)
      .map(skill => ({
        kind: "skill" as const,
        id: skill.id,
        label: skill.name,
      })),
    ...(input.home?.sandboxes ?? []).map(sandbox => ({
      kind: "sandbox" as const,
      id: sandbox.id,
      label: sandbox.name,
    })),
  ]);
  const linked = uniqueTargets(
    input.resourceLinks
      .filter(link => isMentionableKind(link.kind))
      .map(targetFromLink),
  );
  return { people, resources, linked };
};

export const findMentionTarget = (
  directory: IMentionDirectory,
  kind: string,
  id: string,
): IMentionTarget | null => {
  const match = (targets: readonly IMentionTarget[]) =>
    targets.find(target => target.kind === kind && target.id === id) ?? null;
  return (
    match(directory.people) ??
    match(directory.resources) ??
    match(directory.linked)
  );
};
