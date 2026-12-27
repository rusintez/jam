import type {
  IAccountMemberRole,
  IApprovalPolicy,
  ICapabilities,
  ICollaborator,
  IInboxRow,
  IProject,
  IThreadAgentStatus,
  IThreadSummary,
  IUser,
  IWorkspace,
} from "../contracts";
import { parseModelId, parseThinkingLevel } from "../model-settings";
import { parseProjectColor, parseProjectGlyph } from "../projects/model";

export type IUserRow = {
  id: string;
  email: string;
  name: string;
  picture: string | null;
};

export type IAccountRow = {
  id: string;
  principal_user_id: string;
  name: string;
  plan: string;
};

export type IWorkspaceRow = {
  id: string;
  account_id: string;
  name: string;
  slug: string;
  image_key?: string | null;
  image_updated_at?: number | null;
  approval_policy?: string | null;
  default_model_id?: string | null;
  default_thinking_level?: string | null;
};

export const parseApprovalPolicy = (
  value: string | null | undefined,
): IApprovalPolicy => (value === "all" ? "all" : "destructive");

export const workspaceImageUrl = (row: {
  id: string;
  image_key?: string | null;
  image_updated_at?: number | null;
}) =>
  row.image_key
    ? `/api/shell/workspaces/${encodeURIComponent(row.id)}/image?v=${row.image_updated_at ?? 0}`
    : null;

export type IProjectRow = {
  id: string;
  workspace_id: string;
  name: string;
  glyph?: string | null;
  color?: string | null;
  archived_at?: number | null;
  created_at: number;
};

export type IThreadRow = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  kind: "thread" | "cos";
  title: string;
  read_only: number;
  created_by: string;
  last_message_at: number | null;
  last_summary: string | null;
  last_author_name: string | null;
  created_at: number;
  model_id?: string | null;
  thinking_level?: string | null;
  agent_status?: string | null;
  plan_mode?: number | null;
  archived_at?: number | null;
};

export const parseThreadAgentStatus = (
  value: string | null | undefined,
): IThreadAgentStatus | null =>
  value === "working" || value === "approval" ? value : null;

export const toUser = (row: IUserRow): IUser => ({
  id: row.id,
  email: row.email,
  name: row.name,
  picture: row.picture,
});

export const toProject = (row: IProjectRow): IProject => ({
  id: row.id,
  workspaceId: row.workspace_id,
  name: row.name,
  glyph: parseProjectGlyph(row.glyph),
  color: parseProjectColor(row.color),
  ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
  createdAt: row.created_at,
});

export const toWorkspace = (row: IWorkspaceRow): IWorkspace => {
  const defaultModelId = parseModelId(row.default_model_id);
  const defaultThinkingLevel = parseThinkingLevel(row.default_thinking_level);
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    slug: row.slug,
    imageUrl: workspaceImageUrl(row),
    approvalPolicy: parseApprovalPolicy(row.approval_policy),
    ...(defaultModelId ? { defaultModelId } : {}),
    ...(defaultThinkingLevel ? { defaultThinkingLevel } : {}),
  };
};

export const toThreadSummary = (
  row: IThreadRow,
  collaborators: ICollaborator[],
): IThreadSummary => {
  const modelId = parseModelId(row.model_id);
  const thinkingLevel = parseThinkingLevel(row.thinking_level);
  const agentStatus = parseThreadAgentStatus(row.agent_status);
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    projectId: row.project_id,
    kind: row.kind,
    title: row.title,
    readOnly: Boolean(row.read_only),
    ...(agentStatus ? { agentStatus } : {}),
    planMode: Boolean(row.plan_mode),
    ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
    createdBy: row.created_by,
    lastMessageAt: row.last_message_at,
    lastSummary: row.last_summary,
    lastAuthorName: row.last_author_name,
    collaborators,
    createdAt: row.created_at,
    ...(modelId ? { modelId } : {}),
    ...(thinkingLevel ? { thinkingLevel } : {}),
  };
};

export const toInboxRow = (thread: IThreadSummary): IInboxRow | null => {
  if (thread.lastMessageAt === null) return null;
  return {
    threadId: thread.id,
    workspaceId: thread.workspaceId,
    threadTitle: thread.title,
    readOnly: thread.readOnly,
    lastMessageAt: thread.lastMessageAt,
    lastSummary: thread.lastSummary ?? "",
    lastAuthorName: thread.lastAuthorName ?? "Unknown",
  };
};

export const capabilitiesFor = (isPrincipal: boolean): ICapabilities => ({
  principal: isPrincipal,
  cos: isPrincipal,
  library: isPrincipal,
  manageWorkspace: isPrincipal,
  createThread: isPrincipal,
  inviteToThread: isPrincipal,
  linkResources: isPrincipal,
});

export const roleForAccount = (
  user: IUserRow,
  account: IAccountRow,
): IAccountMemberRole =>
  account.principal_user_id === user.id ? "principal" : "member";

type IPartLike = {
  type?: string;
  text?: string;
  markdown?: string;
  name?: string;
  label?: string;
  widget?: {
    kind?: string;
    location?: string;
    temperature?: number;
    unit?: string;
    title?: string;
    members?: { name?: string }[];
    sites?: { title?: string }[];
  };
};

const widgetText = (widget: NonNullable<IPartLike["widget"]>) => {
  if (widget.kind === "weather") {
    return `[Weather: ${widget.location ?? ""} ${widget.temperature ?? ""}°${widget.unit ?? ""}]`;
  }
  if (widget.kind === "team") {
    const names = (widget.members ?? [])
      .map(member => member.name)
      .filter(Boolean)
      .join(", ");
    return `[Team: ${names}]`;
  }
  const titles = (widget.sites ?? [])
    .map(site => site.title)
    .filter(Boolean)
    .join(", ");
  return `[Sites: ${titles}]`;
};

const PART_TEXT: Record<string, (value: IPartLike) => string> = {
  text: value => value.text ?? "",
  markdown: value => value.markdown ?? "",
  mention: value => (value.label ? `@${value.label}` : ""),
  file: value => `[File: ${value.name ?? "attachment"}]`,
  widget: value => (value.widget ? widgetText(value.widget) : ""),
};

const partText = (part: unknown) => {
  if (!part || typeof part !== "object") return "";
  const value = part as IPartLike;
  const extract = value.type ? PART_TEXT[value.type] : undefined;
  return extract ? extract(value) : "";
};

export const messageText = (parts: readonly unknown[]) =>
  parts.map(partText).filter(Boolean).join(" ");

export const summaryLine = (text: string, maxLength = 140) => {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
};
