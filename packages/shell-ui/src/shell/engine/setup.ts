import type {
  ISetupAction,
  ISetupActionId,
  IThreadSummary,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";

export type ISetupActionMeta = {
  id: ISetupActionId;
  title: string;
  hint: string;
};

export const setupActions: readonly ISetupActionMeta[] = [
  {
    id: "thread",
    title: "Start a thread",
    hint: "Give Breezy a task or paste some notes.",
  },
  {
    id: "project",
    title: "Add a project",
    hint: "Keep related threads together.",
  },
  {
    id: "brand",
    title: "Set up your company brand",
    hint: "Give Breezy your website to create a brand guide for Studio.",
  },
  {
    id: "invite",
    title: "Invite a teammate",
    hint: "Choose a thread to share. They’ll only get access to that thread.",
  },
];

export const setupEmailPlaceholders = [
  { name: "Gmail", status: "Coming soon" },
  { name: "Microsoft 365", status: "Coming soon" },
] as const;

export const setupActionMeta = (id: ISetupActionId) =>
  setupActions.find(action => action.id === id) ?? setupActions[0];

export const setupActionFor = (
  summary: IWorkspaceSetup,
  id: ISetupActionId,
): ISetupAction | undefined => summary.actions.find(action => action.id === id);

export const setupFinished = (summary: IWorkspaceSetup) =>
  summary.actions.every(action => action.status !== "open");

export const setupStatusLabel = (summary: IWorkspaceSetup) => {
  if (!setupFinished(summary)) return "Set up your workspace";
  return summary.skipped.length > 0 ? "Setup set aside" : "Workspace ready";
};

export const setupCountLabel = (summary: IWorkspaceSetup) =>
  `${summary.completed} of ${summary.total}`;

export const setupFirstOpenId = (summary: IWorkspaceSetup) =>
  summary.actions.find(action => action.status === "open")?.id ?? null;

export const setupSkippedActions = (summary: IWorkspaceSetup) =>
  summary.actions.filter(action => action.status === "skipped");

export const setupProgress = (summary: IWorkspaceSetup) =>
  summary.total > 0
    ? Math.min(1, Math.max(0, summary.completed / summary.total))
    : summary.skipped.length > 0
      ? 0
      : 1;

export const eligibleInviteThreads = (
  threads: readonly IThreadSummary[],
): IThreadSummary[] =>
  threads
    .filter(thread => thread.kind === "thread" && !thread.readOnly)
    .toSorted(
      (left, right) =>
        (right.lastMessageAt ?? right.createdAt) -
        (left.lastMessageAt ?? left.createdAt),
    );

export const startPromptForThread = (title?: string | null) => {
  const clean = title?.trim();
  return clean
    ? `Turn these notes into a first draft for ${clean}. Pull out next steps and flag any decisions we still need to make.`
    : "Turn these notes into a clear first draft. Pull out next steps and flag any decisions we still need to make.";
};

export const teammateCatchUpDraft = (title: string) =>
  `Catch me up on “${title}”. What’s been decided, and where can I help next?`;

export const teammateReplyDraft = (title: string) =>
  `Help me draft a reply in “${title}”. Here’s the point I want to make: `;

export const BRAND_RETURN_STORAGE_KEY = "shell-brand-return";
