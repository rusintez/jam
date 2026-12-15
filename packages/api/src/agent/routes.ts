import type { AgentMessage } from "./messages";
import { parsePromptInput } from "./context";
import { parsePageQuery } from "../pagination";
import { runningRunRows } from "./runs";
import type { AgentActivityStatus, AgentSubagentStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];
type PromptInput = Exclude<ReturnType<typeof parsePromptInput>, Response>;

export type IAgentRoutesHost = {
  deepseekReady: () => boolean;
  ask: (
    message: PromptInput["message"],
    context: PromptInput["context"],
    attachments: PromptInput["attachments"],
  ) => Promise<AgentMessage>;
  sql: () => SqlStorage;
  recoverRuns: () => Promise<void>;
  syncSubagents: () => Promise<void>;
  historyPage: (before: number | undefined, limit: number) => unknown;
  activity: () => unknown;
  recentEvents: () => unknown;
  save: (message: AgentMessage) => void;
  addEvent: (kind: string, data: unknown) => void;
  steerSession: (message: string) => Promise<unknown>;
  abortHarness: () => Promise<unknown>;
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void;
  markApplied: (id: string) => void;
  recoverRoute: () => Promise<Response>;
  timeoutRuns: () => Promise<void>;
  compactContext: () => Promise<void>;
};

const promptRoute = async (host: IAgentRoutesHost, request: Request) => {
  if (!host.deepseekReady()) {
    return Response.json(
      { error: "DeepSeek is not configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    context?: string;
  } | null;
  const prompt = parsePromptInput(body);
  if (prompt instanceof Response) return prompt;
  try {
    const reply = await host.ask(
      prompt.message,
      prompt.context,
      prompt.attachments,
    );
    return Response.json({ message: reply });
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error);
    return Response.json({ error: "Agent request failed" }, { status: 502 });
  }
};

const getRoute = async (host: IAgentRoutesHost, url: URL) => {
  await host.recoverRuns();
  await host.syncSubagents();
  const { before, limit } = parsePageQuery(url);
  const subagents = host
    .sql()
    .exec<{
      id: string;
      title: string;
      status: AgentSubagentStatus;
      result: string;
      updated_at: number;
    }>(
      "SELECT id, title, status, result, updated_at FROM agent_subagents ORDER BY created_at ASC LIMIT 50",
    )
    .toArray()
    .map(row => ({
      id: row.id,
      title: row.title,
      status: row.status,
      result: row.result,
      updatedAt: row.updated_at,
    }));
  return Response.json({
    ...(host.historyPage(before, limit) as object),
    activity: host.activity(),
    subagents,
    events: host.recentEvents(),
  });
};

const steerRoute = async (host: IAgentRoutesHost, request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    message?: string;
  } | null;
  const message = body?.message?.trim();
  if (!message) {
    return Response.json({ error: "Message required" }, { status: 400 });
  }
  const user: AgentMessage = {
    id: crypto.randomUUID(),
    role: "user",
    text: message,
    actions: [],
    createdAt: Date.now(),
  };
  host.save(user);
  host.addEvent("steer", { message });
  await host.steerSession(message);
  return Response.json({ ok: true, message: user });
};

const abortRoute = async (host: IAgentRoutesHost) => {
  const running = runningRunRows(host.sql());
  await host.abortHarness();
  for (const run of running) {
    host
      .sql()
      .exec(
        "UPDATE agent_runs SET status = 'aborted' WHERE id = ? AND status = 'running'",
        run.id,
      );
    host.finishActivity(run.id, "aborted", "Stopped by user");
  }
  host.addEvent("run", { status: "aborted" });
};

const appliedRoute = (host: IAgentRoutesHost, path: string) => {
  const messageId = path.slice("/messages/".length, -"/applied".length);
  host.markApplied(messageId);
  return Response.json({ ok: true });
};

const postRoute = async (
  host: IAgentRoutesHost,
  request: Request,
  path: string,
) => {
  if (path === "/abort") {
    await abortRoute(host);
    return Response.json({ ok: true });
  }
  if (path === "/steer") return steerRoute(host, request);
  if (path.startsWith("/messages/") && path.endsWith("/applied")) {
    return appliedRoute(host, path);
  }
  if (path === "/recover") return host.recoverRoute();
  if (path === "/timeout") {
    await host.timeoutRuns();
    return Response.json({ ok: true });
  }
  if (path === "/compact") {
    await host.compactContext();
    return Response.json({ ok: true });
  }
  return promptRoute(host, request);
};

export const handleAgentRequest = (
  host: IAgentRoutesHost,
  request: Request,
) => {
  const url = new URL(request.url);
  if (request.method === "GET") return getRoute(host, url);
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  return postRoute(host, request, url.pathname);
};
