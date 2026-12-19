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
) => (resource ? [`Summarize ${resource.name}`, `Use ${resource.name}?`] : []);

const projectStarters = (
  project: IWorkspaceHome["projects"][number] | undefined,
) => (project ? [`Plan ${project.name}`, `Issues in ${project.name}?`] : []);

const titleStarters = (title: string) => {
  const clean = threadTitleOf(title);
  return clean ? [`Plan "${clean}"`, `Next steps for "${clean}"`] : [];
};

const cosProjectStarter = (projects: IWorkspaceHome["projects"]) => {
  if (projects.length === 1) return `Status on ${projects[0]!.name}`;
  if (projects.length > 1) return `Review ${projects.length} projects`;
  return "Summarize account";
};

const cosInboxStarter = (inboxCount: number) => {
  if (inboxCount <= 0) return "Today's priorities?";
  return `Triage ${inboxCount} ${inboxCount === 1 ? "update" : "updates"}`;
};

const cosResourceStarter = (resourceCount: number) =>
  resourceCount > 0 ? "Review linked resources" : "Plan my week";

const cosStarters = (home?: IWorkspaceHome | null) => {
  const inboxCount = home?.inbox.length ?? 0;
  const projects = home?.projects ?? [];
  const resources = home?.resources ?? [];
  return [
    cosInboxStarter(inboxCount),
    cosProjectStarter(projects),
    cosResourceStarter(resources.length),
    "Today's priorities?",
    "Summarize account",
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
  const accountName = home?.workspace.name ?? "this account";
  return uniqueLimit(
    [
      ...resourceStarters(snapshot.resourceLinks[0]),
      ...projectStarters(project),
      ...titleStarters(snapshot.thread.title),
      `Summarize ${accountName}`,
      "Today's priorities?",
      "Plan my project",
    ],
    3,
  );
};

const followUpFromPlan = (plan: IThreadPlan | undefined) => {
  if (plan?.status === "active") return "Current blockers?";
  if (plan?.status === "completed") return "Plan next phase";
  return null;
};

const followUpFromList = (
  hasList: boolean,
  mentionsPlan: boolean,
  projectName: string | undefined,
) => {
  if (!hasList && !mentionsPlan) return null;
  return mentionsPlan
    ? projectName
      ? `Start ${projectName} plan`
      : "Start the plan"
    : "Make a plan";
};

const followUpFromProject = (
  project: IWorkspaceHome["projects"][number] | undefined,
  matchedProject: boolean,
  mentionsPlan: boolean,
) =>
  project && (matchedProject || mentionsPlan)
    ? `Next steps for ${project.name}`
    : null;

const followUpFromInbox = (inboxCount: number, mentionsInbox: boolean) => {
  if (inboxCount <= 0) return null;
  if (mentionsInbox) return "Triage remaining inbox";
  return `Triage ${inboxCount} ${inboxCount === 1 ? "update" : "updates"}`;
};

const followUpFromSchedule = (text: string) =>
  /schedule|remind|follow.?up|today|tomorrow/.test(text)
    ? "Follow up tomorrow"
    : null;

const threadFollowUps = (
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
      "What's next?",
      "Draft follow-up",
      "Make a plan",
    ],
    3,
  );
};

export const followUpSuggestions = (
  snapshot: IThreadSnapshot,
  home?: IWorkspaceHome | null,
): string[] => {
  if (activeRuns(snapshot.runs).length > 0) return [];
  const last = snapshot.messages.at(-1);
  if (!last || last.authorKind !== "agent") return [];
  return threadFollowUps(snapshot, home ?? undefined, last);
};
