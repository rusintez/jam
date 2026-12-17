import type { IThreadRun } from "@uikit/shell-api/contracts";

type IToolArgs = Record<string, unknown>;
type IToolFormatter = (args: IToolArgs, done: boolean) => string;

const trimValue = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

const short = (value: string, max = 44) => {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
};

const pick = (done: boolean, active: string, completed: string) =>
  done ? completed : active;

const baseName = (path: string) => {
  const clean = path.replace(/\/+$/, "");
  return clean.split("/").pop() ?? clean;
};

const filePhrase = (path: string) =>
  path ? `“${short(baseName(path), 28)}”` : "a file";

const safeHost = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const commandPhrase = (command: string, done: boolean) => {
  if (!command) return pick(done, "Running a command", "Ran a command");
  return `${pick(done, "Running", "Ran")} \`${short(command, 34)}\``;
};

const webSearchPhrase = (args: IToolArgs, done: boolean) => {
  const query = short(trimValue(args.query), 42);
  if (!query) return pick(done, "Searching the web", "Searched the web");
  return `${pick(done, "Searching", "Searched")} the web for “${query}”`;
};

const webFetchPhrase = (args: IToolArgs, done: boolean) => {
  const host = safeHost(trimValue(args.url));
  if (!host) return pick(done, "Reading a web page", "Read a web page");
  return `${pick(done, "Reading", "Read")} ${host}`;
};

const publishPhrase = (args: IToolArgs, done: boolean) => {
  const title = short(trimValue(args.title), 34);
  if (!title) {
    return pick(done, "Publishing a preview", "Published a preview");
  }
  return `${pick(done, "Publishing", "Published")} “${title}”`;
};

const exposePhrase = (args: IToolArgs, done: boolean) => {
  const port = args.port;
  const suffix = typeof port === "number" ? ` on port ${port}` : "";
  return `${pick(done, "Publishing", "Published")} a live site${suffix}`;
};

const TOOL_FORMATTERS: Record<string, IToolFormatter> = {
  sandbox_exec: (args, done) => commandPhrase(trimValue(args.command), done),
  sandbox_read: (args, done) =>
    `${pick(done, "Reading", "Read")} ${filePhrase(trimValue(args.path))}`,
  sandbox_write: (args, done) =>
    `${pick(done, "Writing", "Wrote")} ${filePhrase(trimValue(args.path))}`,
  sandbox_list: (_args, done) =>
    pick(done, "Looking through files", "Looked through files"),
  sandbox_delete: (args, done) =>
    `${pick(done, "Removing", "Removed")} ${filePhrase(trimValue(args.path))}`,
  web_search: webSearchPhrase,
  web_fetch: webFetchPhrase,
  publish_artifact: publishPhrase,
  resolve_artifact_comment: (_args, done) =>
    pick(done, "Resolving a comment", "Resolved a comment"),
  expose_port: exposePhrase,
  list_sites: (_args, done) =>
    pick(done, "Checking live sites", "Checked live sites"),
  remove_site: (_args, done) =>
    pick(done, "Taking a site offline", "Took a site offline"),
  schedule_create: (_args, done) =>
    pick(done, "Setting a reminder", "Set a reminder"),
  schedule_list: (_args, done) =>
    pick(done, "Checking reminders", "Checked reminders"),
  schedule_cancel: (_args, done) =>
    pick(done, "Canceling a reminder", "Canceled a reminder"),
  set_style_guide: (_args, done) =>
    pick(done, "Updating the style guide", "Updated the style guide"),
  attach_file: (_args, done) =>
    pick(done, "Attaching a file", "Attached a file"),
};

export const parseToolArgs = (input?: string): IToolArgs => {
  if (!input?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(input);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as IToolArgs)
      : {};
  } catch {
    return {};
  }
};

export const friendlyToolLabel = (
  name: string,
  input?: string,
  status: "running" | "done" | "error" = "running",
) => {
  const done = status === "done";
  const formatter = TOOL_FORMATTERS[name];
  if (formatter) return formatter(parseToolArgs(input), done);
  const human = name.replaceAll("_", " ").trim() || "a tool";
  return done ? `Used ${human}` : `Using ${human}`;
};

export const friendlyThought = (
  text: string,
  status: "streaming" | "done" = "done",
) => {
  const clean = text
    .replace(/[#>*_`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const detail = clean ? short(clean, 76) : "";
  return {
    title: status === "streaming" ? "Thinking…" : "Thought",
    detail,
  };
};

const activePartText = (part: IThreadRun["parts"][number]) => {
  if (part.type === "tool" && part.status === "running") {
    return friendlyToolLabel(part.name, part.input, "running");
  }
  if (part.type === "thought" && part.status === "streaming") {
    return "Thinking…";
  }
  if (part.type === "progress" && part.text.trim()) {
    return short(part.text, 72);
  }
  return "";
};

const activeStepText = (run: Pick<IThreadRun, "parts">) => {
  const parts = run.parts;
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    const text = part ? activePartText(part) : "";
    if (text) return text;
  }
  return "Working on it…";
};

export const friendlyRunStatus = (
  run: Pick<IThreadRun, "status" | "parts" | "error">,
) => {
  if (run.status === "queued") return "Queued…";
  if (run.status === "error") return "Something went wrong";
  if (run.status === "aborted") return "Stopped";
  if (run.status === "completed") return "Done";
  return activeStepText(run);
};
