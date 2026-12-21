import { defineSignal } from "@earendil-works/pi-durable";
import { bool, obj, opt, str } from "@earendil-works/pi-schema";
import type { IApprovalPart, IApprovalPolicy, IThreadRun } from "../contracts";
import { redactAuditValue } from "../audit/service";
import type { IThreadSql } from "./store";

export const APPROVAL_TTL_MS = 24 * 60 * 60 * 1000;

export const ApprovalSignal = defineSignal({
  name: "app.approval",
  version: 1,
  schema: obj({ allow: bool(), by: str(), reason: opt(str()) }),
});

export type IApprovalSignalValue = {
  allow: boolean;
  by: string;
  reason?: string;
};

export type IApprovalRisk = "destructive" | "external" | "write";
export type IApprovalStatus =
  | "pending"
  | "approved"
  | "denied"
  | "expired"
  | "cancelled";

export type IApprovalToolPolicy = {
  risk: IApprovalRisk;
  title: string;
  description: string;
};

const APPROVAL_POLICIES: Record<string, IApprovalToolPolicy> = {
  delete_workspace: {
    risk: "destructive",
    title: "Delete workspace",
    description:
      "Permanently deletes the workspace, its threads, resources, and sandboxes.",
  },
  archive_project: {
    risk: "destructive",
    title: "Archive project",
    description: "Hides the project and its threads from active views.",
  },
  archive_thread: {
    risk: "destructive",
    title: "Archive thread",
    description: "Hides the thread from active views.",
  },
  archive_resource: {
    risk: "destructive",
    title: "Archive resource",
    description: "Hides a Library resource from Library and linked threads.",
  },
  archive_artifact: {
    risk: "destructive",
    title: "Archive artifact",
    description: "Hides the artifact and its versions from Drive and Studio.",
  },
  archive_board: {
    risk: "destructive",
    title: "Archive board",
    description: "Hides the board from Library and linked threads.",
  },
  archive_site: {
    risk: "destructive",
    title: "Archive site exposure",
    description: "Stops serving the public site URL and archives it.",
  },
  expose_workspace_site: {
    risk: "external",
    title: "Expose public site",
    description: "Publishes a sandbox port at a public HTTPS URL.",
  },
  update_site: {
    risk: "external",
    title: "Update public site",
    description: "Changes the public site address or settings.",
  },
  expose_port: {
    risk: "external",
    title: "Expose sandbox port",
    description: "Publishes a sandbox port at a public HTTPS URL.",
  },
  archive_port: {
    risk: "destructive",
    title: "Archive site exposure",
    description: "Stops serving the public site URL and archives it.",
  },
  revoke_invite: {
    risk: "destructive",
    title: "Revoke invite",
    description: "Invalidates an invite before it is accepted.",
  },
  remove_thread_member: {
    risk: "destructive",
    title: "Remove thread member",
    description: "Revokes a teammate's access to this thread.",
  },
  remove_workspace_member: {
    risk: "destructive",
    title: "Remove workspace member",
    description: "Removes a teammate from the account and shared threads.",
  },
  sandbox_delete: {
    risk: "destructive",
    title: "Delete sandbox file",
    description: "Deletes files from a workspace sandbox.",
  },
  propose_plan: {
    risk: "write",
    title: "Approve plan",
    description:
      "Activates the proposed multi-step plan and switches the thread to Build mode before the agent continues.",
  },
  gmail_labels_delete: {
    risk: "destructive",
    title: "Delete Gmail label",
    description:
      "Deletes a Gmail label from the connected Google account and removes it from messages.",
  },
  gmail_send_email: {
    risk: "external",
    title: "Send Gmail email",
    description: "Sends an email from the connected Google account.",
  },
  microsoft_mail_send: {
    risk: "external",
    title: "Send Outlook email",
    description: "Sends an email from the connected Microsoft account.",
  },
  microsoft_drafts_send: {
    risk: "external",
    title: "Send Outlook draft",
    description:
      "Sends an existing draft from the connected Microsoft account.",
  },
  microsoft_drafts_delete: {
    risk: "destructive",
    title: "Delete Outlook draft",
    description: "Deletes a draft from the connected Microsoft mailbox.",
  },
  microsoft_calendar_event_delete: {
    risk: "destructive",
    title: "Delete Outlook calendar event",
    description:
      "Deletes a calendar event from the connected Microsoft account.",
  },
  microsoft_drive_delete: {
    risk: "destructive",
    title: "Delete OneDrive item",
    description: "Deletes a file or folder from the connected OneDrive.",
  },
  google_calendar_delete: {
    risk: "destructive",
    title: "Delete Google Calendar",
    description:
      "Deletes an app-created Google Calendar and all of its events.",
  },
  google_calendar_event_delete: {
    risk: "destructive",
    title: "Delete Google Calendar event",
    description: "Deletes an event from an app-created Google Calendar.",
  },
  google_drive_delete_file: {
    risk: "destructive",
    title: "Delete Google Drive file",
    description: "Permanently deletes an app-accessible Google Drive file.",
  },
};

const READ_ONLY_TOOLS: Record<string, true> = {
  list_workspaces: true,
  get_workspace_overview: true,
  get_workspace_digest: true,
  list_threads: true,
  read_thread: true,
  search_threads: true,
  list_teammates: true,
  list_invites: true,
  list_library: true,
  list_audit_events: true,
  list_artifacts: true,
  get_artifact: true,
  list_boards: true,
  board_outline: true,
  board_read: true,
  board_search: true,
  board_comments: true,
  get_board: true,
  ui_snapshot: true,
  ui_query: true,
  list_thread_artifacts: true,
  list_workspace_sites: true,
  list_sites: true,
  sandbox_read: true,
  sandbox_list: true,
  web_search: true,
  web_fetch: true,
  activate_skill: true,
  read_skill_resource: true,
  schedule_list: true,
  show_widget: true,
  update_plan_step: true,
  google_connection_status: true,
  microsoft_connection_status: true,
  microsoft_mail_list: true,
  microsoft_mail_get: true,
  microsoft_drafts_list: true,
  microsoft_drafts_get: true,
  microsoft_calendar_list: true,
  microsoft_calendar_events_list: true,
  microsoft_calendar_event_get: true,
  microsoft_drive_list: true,
  microsoft_drive_get: true,
  microsoft_drive_read_file: true,
  gmail_labels_list: true,
  google_calendar_list: true,
  google_calendar_events_list: true,
  google_calendar_event_get: true,
  google_drive_list_files: true,
  google_drive_get_file: true,
  google_drive_export_file: true,
  google_docs_read: true,
  google_sheets_read: true,
  google_slides_read: true,
  google_meet_get_space: true,
};

export const isReadOnlyTool = (toolName: string): boolean =>
  Boolean(READ_ONLY_TOOLS[toolName]);

export const approvalPolicyFor = (
  toolName: string,
  policy: IApprovalPolicy = "destructive",
): IApprovalToolPolicy | null => {
  const known = APPROVAL_POLICIES[toolName];
  if (known) return known;
  if (policy !== "all" || READ_ONLY_TOOLS[toolName]) return null;
  const words = toolName.replaceAll("_", " ");
  return {
    risk: "write",
    title: words.charAt(0).toUpperCase() + words.slice(1),
    description:
      "This action changes workspace state and requires approval under the workspace's all-mutations policy.",
  };
};

const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .toSorted()
      .map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
};

export const digestText = async (value: string) => {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
};

export const approvalArgsKey = (toolName: string, args: unknown) =>
  digestText(`${toolName}:${canonicalJson(args)}`);

export const approvalIdFor = async (taskId: string, signalKey: string) =>
  `apr-${(await digestText(`${taskId}:${signalKey}`)).slice(0, 24)}`;

const MAX_ARGS_PREVIEW = 1200;

export const approvalArgsPreview = (args: unknown) => {
  const text = JSON.stringify(redactAuditValue(args), null, 2) ?? "{}";
  return text.length > MAX_ARGS_PREVIEW
    ? `${text.slice(0, MAX_ARGS_PREVIEW)}...`
    : text;
};

export type IApprovalRecord = {
  approvalId: string;
  runId: string;
  taskId: string;
  signalKey: string;
  toolName: string;
  risk: IApprovalRisk;
  title: string;
  description: string;
  argsPreview: string;
  status: IApprovalStatus;
  createdAt: number;
  expiresAt: number;
  decidedBy: string | null;
  decidedAt: number | null;
  reason: string | null;
};

type IApprovalRow = {
  approval_id: string;
  run_id: string;
  task_id: string;
  signal_key: string;
  tool_name: string;
  risk: IApprovalRisk;
  title: string;
  description: string;
  args_preview: string;
  status: IApprovalStatus;
  created_at: number;
  expires_at: number;
  decided_by: string | null;
  decided_at: number | null;
  reason: string | null;
};

const toApprovalRecord = (row: IApprovalRow): IApprovalRecord => ({
  approvalId: row.approval_id,
  runId: row.run_id,
  taskId: row.task_id,
  signalKey: row.signal_key,
  toolName: row.tool_name,
  risk: row.risk,
  title: row.title,
  description: row.description,
  argsPreview: row.args_preview,
  status: row.status,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  decidedBy: row.decided_by,
  decidedAt: row.decided_at,
  reason: row.reason,
});

export const approvalPartOf = (record: IApprovalRecord): IApprovalPart => ({
  type: "approval_request",
  approvalId: record.approvalId,
  title: record.title,
  description: record.description,
  status: record.status,
  toolName: record.toolName,
  risk: record.risk,
  argsPreview: record.argsPreview,
  requestedAt: record.createdAt,
  expiresAt: record.expiresAt,
  decidedBy: record.decidedBy,
  decidedAt: record.decidedAt,
  reason: record.reason,
});

export const getApprovalRecord = (sql: IThreadSql, approvalId: string) => {
  const row = sql
    .exec<IApprovalRow>(
      "SELECT * FROM thread_approvals WHERE approval_id = ?",
      approvalId,
    )
    .toArray()[0];
  return row ? toApprovalRecord(row) : null;
};

export const listApprovalRecords = (sql: IThreadSql): IApprovalRecord[] =>
  sql
    .exec<IApprovalRow>(
      "SELECT * FROM thread_approvals ORDER BY created_at ASC",
    )
    .toArray()
    .map(toApprovalRecord);

export const pendingApprovalRecordsForRun = (
  sql: IThreadSql,
  runId: string,
): IApprovalRecord[] =>
  sql
    .exec<IApprovalRow>(
      `SELECT * FROM thread_approvals
       WHERE run_id = ? AND status = 'pending'
       ORDER BY created_at ASC`,
      runId,
    )
    .toArray()
    .map(toApprovalRecord);

export const insertApprovalRecord = (
  sql: IThreadSql,
  record: IApprovalRecord,
) => {
  sql.exec(
    `INSERT OR IGNORE INTO thread_approvals
      (approval_id, run_id, task_id, signal_key, tool_name, risk, title,
       description, args_preview, status, created_at, expires_at, decided_by,
       decided_at, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    record.approvalId,
    record.runId,
    record.taskId,
    record.signalKey,
    record.toolName,
    record.risk,
    record.title,
    record.description,
    record.argsPreview,
    record.status,
    record.createdAt,
    record.expiresAt,
    record.decidedBy,
    record.decidedAt,
    record.reason,
  );
  return getApprovalRecord(sql, record.approvalId);
};

export const updateApprovalStatus = (
  sql: IThreadSql,
  input: {
    approvalId: string;
    status: IApprovalStatus;
    decidedBy: string | null;
    reason: string | null;
  },
) => {
  sql.exec(
    `UPDATE thread_approvals
     SET status = ?, decided_by = ?, decided_at = ?, reason = ?
     WHERE approval_id = ? AND status = 'pending'`,
    input.status,
    input.decidedBy,
    Date.now(),
    input.reason,
    input.approvalId,
  );
  return getApprovalRecord(sql, input.approvalId);
};

export const mergeApprovalPartsIntoRuns = (
  runs: readonly IThreadRun[],
  records: readonly IApprovalRecord[],
): IThreadRun[] => {
  const byRun = new Map<string, IApprovalPart[]>();
  for (const record of records) {
    if (record.toolName === "propose_plan") continue;
    const parts = byRun.get(record.runId) ?? [];
    parts.push(approvalPartOf(record));
    byRun.set(record.runId, parts);
  }
  return runs.map(run => {
    const additions = byRun.get(run.id);
    if (!additions?.length) return run;
    const existing = new Set(
      run.parts.flatMap(part =>
        part.type === "approval_request" ? [part.approvalId] : [],
      ),
    );
    const next = additions.filter(part => !existing.has(part.approvalId));
    return next.length ? { ...run, parts: [...run.parts, ...next] } : run;
  });
};
