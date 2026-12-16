import type {
  ISandboxSummary,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";

const STATUS_LABELS: Record<string, string> = {
  running: "Ready",
  ready: "Ready",
  warm: "Ready",
  cold: "Idle",
  stopped: "Idle",
  starting: "Starting",
  provisioning: "Starting",
  creating: "Starting",
  error: "Unavailable",
  failed: "Unavailable",
};

export const sandboxStatusLabel = (status?: string) => {
  const value = (status ?? "").trim().toLowerCase();
  return STATUS_LABELS[value] ?? "Idle";
};

export const sandboxRoleLabel = (
  link: Pick<IThreadResourceLink, "isDefault">,
) => (link.isDefault ? "Default workspace sandbox" : "Workspace sandbox");

export const defaultSandboxIds = (sandboxes: readonly ISandboxSummary[]) => {
  const preferred =
    sandboxes.find(sandbox => sandbox.isDefault) ?? sandboxes[0];
  return preferred ? [preferred.id] : [];
};

export const toggleSandboxId = (
  current: readonly string[],
  sandboxId: string,
) =>
  current.includes(sandboxId)
    ? current.filter(id => id !== sandboxId)
    : [...current, sandboxId];

const TOOL_LABELS: Record<string, string> = {
  sandbox_exec: "Run command in sandbox",
  sandbox_read: "Read sandbox file",
  sandbox_write: "Write sandbox file",
  sandbox_list: "List sandbox files",
  sandbox_delete: "Remove sandbox file",
  web_search: "Search the web",
  web_fetch: "Fetch web page",
};

export const sandboxToolLabel = (name: string) => TOOL_LABELS[name] ?? name;
