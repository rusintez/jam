import type {
  IThreadMessage,
  IThreadPlan,
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { activeRuns } from "./runs";

const uniqueLimit = (
  values: ReadonlyArray<string | null | undefined>,
  limit = 3,
) => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const text = value?.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
    if (result.length >= limit) break;
  }
  return result;
};

const threadTitleOf = (title: string) => {
  const trimmed = title.trim();
  if (!trimmed || /^(new thread|untitled thread)$/i.test(trimmed)) return null;
  return trimmed;
};

const messageTextOf = (message: IThreadMessage) =>
  message.parts
    .map(part => {
      if (part.type === "markdown") return part.markdown;
      if (part.type === "text") return part.text;
      return "";
    })
    .filter(Boolean)
    .join("\n");

const resourceStarters = (
  resource: IThreadSnapshot["resourceLinks"][number] | undefined,
) =>
  resource
    ? [`Summarize ${resource.name}`, `How should I use ${resource.name} here?`]
    : [];

const projectStarters = (
  project: IWorkspaceHome["projects"][number] | undefined,
) =>
  project
    ? [
        `Draft a plan for ${project.name}`,
        `What needs attention in ${project.name}?`,
      ]
    : [];

const titleStarters = (title: string) => {
  const clean = threadTitleOf(title);
  return clean
    ? [`Draft a plan for "${clean}"`, `Outline the next steps for "${clean}"`]
    : [];
};

const cosProjectStarter = (projects: IWorkspaceHome["projects"]) => {
  if (projects.length === 1)
    return `Give me a status update on ${projects[0]!.name}`;
  if (projects.length > 1) {
    return `What needs attention across my ${projects.length} projects?`;
  }
  return "Summarize this workspace";
};

const cosInboxStarter = (inboxCount: number) =>
  inboxCount > 0
    ? `Triage my ${inboxCount} inbox updates`
    : "What should I focus on today?";

const cosResourceStarter = (resourceCount: number) =>
  resourceCount > 0
    ? "Which linked resources should I review?"
    : "Draft a plan for my week";

const cosStarters = (home?: IWorkspaceHome | null) => {
  const inboxCount = home?.inbox.length ?? 0;
  const projects = home?.projects ?? [];
  const resources = home?.resources ?? [];
  return [
    cosInboxStarter(inboxCount),
    cosProjectStarter(projects),
    cosResourceStarter(resources.length),
    "What should I focus on today?",
    "Summarize this workspace",
  ];
};

export const starterSuggestions = (
  snapshot: IThreadSnapshot,
  home?: IWorkspaceHome | null,
): string[] => {
  if (snapshot.thread.kind === "cos") {
    return uniqueLimit(cosStarters(home), 3);
  }
  const project = home?.projects.find(
    item => item.id === snapshot.thread.projectId,
  );
  const workspaceName = home?.workspace.name ?? "this workspace";
  return uniqueLimit(
    [
      ...resourceStarters(snapshot.resourceLinks[0]),
      ...projectStarters(project),
      ...titleStarters(snapshot.thread.title),
      `Summarize ${workspaceName}`,
      "What should I focus on today?",
      "Draft a plan for my project",
    ],
    3,
  );
};

const followUpFromPlan = (plan: IThreadPlan | undefined) => {
  if (plan?.status === "active") return "What's blocking the current plan?";
  if (plan?.status === "completed") return "Start a follow-up plan";
  return null;
};

const followUpFromList = (
  hasList: boolean,
  mentionsPlan: boolean,
  projectName: string | undefined,
) => {
  if (!hasList && !mentionsPlan) return null;
  return mentionsPlan
    ? `Turn that plan into action for ${projectName ?? "this workspace"}`
    : "Turn that into a plan";
};

const followUpFromProject = (
  project: IWorkspaceHome["projects"][number] | undefined,
  matchedProject: boolean,
  mentionsPlan: boolean,
) =>
  project && (matchedProject || mentionsPlan)
    ? `Give me next steps for ${project.name}`
    : null;

const followUpFromInbox = (inboxCount: number, mentionsInbox: boolean) => {
  if (inboxCount <= 0) return null;
  return mentionsInbox
    ? "Triage the remaining inbox updates"
    : `Triage my ${inboxCount} inbox updates`;
};

const followUpFromSchedule = (text: string) =>
  /schedule|remind|follow.?up|today|tomorrow/.test(text)
    ? "Remind me to follow up tomorrow"
    : null;

const cosFollowUps = (
  snapshot: IThreadSnapshot,
  home: IWorkspaceHome | undefined,
  last: IThreadMessage,
): string[] => {
  const text = messageTextOf(last).toLowerCase();
  const matched = home?.projects.find(item =>
    text.includes(item.name.toLowerCase()),
  );
  const project = matched ?? home?.projects[0];
  const hasList = /(^|\n)\s*(?:[-*+]|\d+[.)])\s+/.test(text);
  const mentionsPlan = /plan|next step|roadmap|milestone|task/.test(text);
  const mentionsInbox = /inbox|unread|reply|triage|thread/.test(text);
  return uniqueLimit(
    [
      followUpFromPlan(snapshot.plan),
      followUpFromList(hasList, mentionsPlan, project?.name),
      followUpFromProject(project, Boolean(matched), mentionsPlan),
      followUpFromInbox(home?.inbox.length ?? 0, mentionsInbox),
      followUpFromSchedule(text),
      "What should I do next?",
      "Draft a follow-up message",
      "Create a plan from that",
    ],
    3,
  );
};

export const followUpSuggestions = (
  snapshot: IThreadSnapshot,
  home?: IWorkspaceHome | null,
): string[] => {
  if (snapshot.thread.kind !== "cos") return [];
  if (activeRuns(snapshot.runs).length > 0) return [];
  const last = snapshot.messages.at(-1);
  if (!last || last.authorKind !== "agent") return [];
  return cosFollowUps(snapshot, home ?? undefined, last);
};
