import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";
import {
  groupAgentTurns,
  mergeAgentEvents,
  type IAgentEvent,
  type IAgentTurn,
} from "./agent-turns";
import {
  eventsForDoc,
  isAgentRunning,
  latestRunStartedAt,
  mergeLiveEvents,
  type IEventBuffer,
} from "./agent-events";
import { latestSuggestionChips } from "./suggestion-chips";
import { splitInline } from "./chat-format";
import { timeoutSignal } from "./abort";
import { copyText } from "./clipboard";
import { useEscapeClose } from "./escape-close";
import { toolInputText } from "./tool-input";
import "./agent-panel.css";

type AgentActivity = {
  id: string;
  kind: string;
  label: string;
  status: string;
  createdAt: number;
};

type AgentEvent = IAgentEvent;

type ToolEvent = {
  callId: string;
  name: string;
  status: "running" | "done" | "error";
  input?: unknown;
  output?: string;
};

type AgentAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

type AgentMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions: IAgentAction[];
  suggestions?: string[];
  attachments?: AgentAttachment[];
  applied?: boolean;
  createdAt: number;
};

const contentLabel = (action: IAgentAction) => {
  if (action.type === "add_sticky")
    return `Add sticky “${action.text.slice(0, 60)}”`;
  if (action.type === "add_shape")
    return `Add ${action.kind}${action.text ? ` “${action.text.slice(0, 50)}”` : ""}`;
  if (action.type === "add_text")
    return `Add text “${action.text.slice(0, 50)}”`;
  if (action.type === "add_code_block")
    return `Add ${action.language ?? "plain"} code block`;
  return null;
};

const layoutLabel = (action: IAgentAction) => {
  if (action.type === "resize_object") return `Resize ${action.objectId}`;
  if (action.type === "duplicate_object") return `Duplicate ${action.objectId}`;
  if (action.type === "group_objects")
    return `Group ${action.objectIds.length} objects`;
  if (action.type === "ungroup_objects")
    return `Ungroup ${action.objectIds.length} objects`;
  if (action.type === "reorder_object")
    return `Move ${action.objectId} ${action.direction}`;
  return null;
};

const edgeLabel = (action: IAgentAction) => {
  if (action.type === "add_connector")
    return `Connect ${action.fromId} → ${action.toId}`;
  if (action.type === "update_connector")
    return `Update edge ${action.connectorId}`;
  if (action.type === "delete_connector")
    return `Delete edge ${action.connectorId}`;
  return null;
};

const styleLabel = (action: IAgentAction) => {
  if (action.type === "set_style")
    return `Style ${action.objectIds.length} object${action.objectIds.length === 1 ? "" : "s"}`;
  if (action.type === "set_title") return `Rename board to “${action.title}”`;
  if (action.type === "add_comment")
    return `Comment “${action.body.slice(0, 50)}”`;
  return null;
};

const editLabel = (action: IAgentAction) => {
  if (action.type === "move_object") return `Move ${action.objectId}`;
  if (action.type === "update_text") return `Update ${action.objectId}`;
  if (action.type === "delete_object") return `Delete ${action.objectId}`;
  return null;
};

const imageLabel = (action: IAgentAction) =>
  action.type === "add_image"
    ? `Add image${action.alt ? ` “${action.alt}”` : ""}`
    : null;

const actionLabel = (action: IAgentAction) =>
  contentLabel(action) ??
  imageLabel(action) ??
  layoutLabel(action) ??
  edgeLabel(action) ??
  styleLabel(action) ??
  editLabel(action) ??
  action.type;

const FALLBACK_SUGGESTIONS = [
  "Summarize this board",
  "Find gaps in this plan",
  "Group related notes",
  "Turn this into a checklist",
];

function SuggestionBar({
  suggestions,
  disabled,
  onPick,
}: {
  suggestions: string[];
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  if (disabled || !suggestions.length) return null;
  return (
    <div
      className="board-agent-suggestions"
      aria-label="Suggested prompts"
      aria-live="polite"
    >
      {suggestions.slice(0, 3).map(suggestion => (
        <button
          key={suggestion}
          type="button"
          className="board-agent-suggestion"
          onClick={() => onPick(suggestion)}
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
}

export function AgentIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
      <path d="M19 3v4M21 5h-4M5 17v3M6.5 18.5h-3" />
    </svg>
  );
}

async function readError(response: Response, fallback: string) {
  const data = (await response.json().catch(() => ({}))) as {
    error?: unknown;
  };
  if (typeof data.error === "string") return data.error;
  if (data.error && typeof data.error === "object") {
    const issue = (data.error as { issues?: { message?: string }[] })
      .issues?.[0];
    if (issue?.message) return issue.message;
    return JSON.stringify(data.error);
  }
  return fallback;
}

async function loadHistory(docId: string, before?: number) {
  const query = before ? `?before=${before}&limit=40` : "?limit=40";
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent${query}`,
    { signal: timeoutSignal(15_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not load agent"));
  return (await response.json()) as {
    messages: AgentMessage[];
    nextCursor?: number | null;
    activity?: AgentActivity[];
    events?: AgentEvent[];
  };
}

async function markApplied(docId: string, messageId: string) {
  await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/messages/${encodeURIComponent(
      messageId,
    )}/applied`,
    { method: "POST" },
  ).catch(() => undefined);
}

async function compactAgent(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/compact`,
    { method: "POST", signal: timeoutSignal(30_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not compact context"));
}

async function askAgent(
  docId: string,
  message: string,
  context: string,
  attachments: AgentAttachment[],
) {
  const response = await fetch(`/api/docs/${encodeURIComponent(docId)}/agent`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, context, attachments }),
  });
  if (!response.ok)
    throw new Error(await readError(response, "Agent request failed"));
  const data = (await response.json()) as { message: AgentMessage };
  return data.message;
}

async function uploadAttachment(docId: string, file: File) {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/attachments`,
    { method: "POST", body: form, signal: timeoutSignal(30_000) },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not upload attachment"));
  }
  return (await response.json()) as { attachment: AgentAttachment };
}

function attachmentUrl(docId: string | undefined, id: string) {
  return docId
    ? `/api/docs/${encodeURIComponent(docId)}/agent/attachments/${encodeURIComponent(id)}`
    : undefined;
}

function AttachmentChips({
  docId,
  attachments,
  onRemove,
}: {
  docId?: string;
  attachments: AgentAttachment[];
  onRemove?: (id: string) => void;
}) {
  if (!attachments.length) return null;
  return (
    <div className="board-agent-attachments">
      {attachments.map(attachment => {
        const href = attachmentUrl(docId, attachment.id);
        return (
          <span className="board-agent-attachment" key={attachment.id}>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {attachment.mime.startsWith("image/") ? (
                  <img src={href} alt={attachment.name} />
                ) : null}
                {attachment.name}
              </a>
            ) : (
              attachment.name
            )}
            {onRemove ? (
              <button
                type="button"
                aria-label={`Remove ${attachment.name}`}
                onClick={() => onRemove(attachment.id)}
              >
                ×
              </button>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

function Proposals({
  actions,
  applied,
}: {
  actions: IAgentAction[];
  applied: boolean;
}) {
  if (!actions.length) return null;
  return (
    <div className="board-agent-proposal">
      <span className="board-agent-proposal-title">
        {applied
          ? "Applied"
          : `${actions.length} board edit${actions.length === 1 ? "" : "s"}`}
      </span>
      <ul>
        {actions.map((action, index) => (
          <li key={`${action.type}-${index}`}>{actionLabel(action)}</li>
        ))}
      </ul>
    </div>
  );
}

function appliedIds(messages: AgentMessage[]) {
  return new Set(
    messages.filter(message => message.applied).map(message => message.id),
  );
}

function applyPending(
  messages: AgentMessage[],
  docId: string,
  onApply: (actions: IAgentAction[]) => void,
) {
  for (const message of messages) {
    if (
      message.role === "assistant" &&
      message.actions.length &&
      !message.applied
    ) {
      onApply(message.actions);
      void markApplied(docId, message.id);
    }
  }
}

function messageOf(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}

function useStick() {
  const stick = React.useRef(true);
  return { stick, setStick: (value: boolean) => (stick.current = value) };
}

const scrollToBottom = (ref: React.RefObject<HTMLDivElement | null>) =>
  requestAnimationFrame(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  });

function useLatest<T>(value: T) {
  const ref = React.useRef(value);
  React.useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

function useInitialHistory(
  docId: string | undefined,
  open: boolean,
  onApply: (actions: IAgentAction[]) => void,
) {
  const [messages, setMessages] = React.useState<AgentMessage[]>([]);
  const [error, setError] = React.useState("");
  const [cursor, setCursor] = React.useState<number | null>(null);
  const [events, setEvents] = React.useState<AgentEvent[]>([]);
  const [applied, setApplied] = React.useState<Set<string>>(new Set());
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const { stick, setStick } = useStick();
  const applyRef = useLatest(onApply);
  React.useEffect(() => {
    if (!open || !docId) return;
    let active = true;
    void loadHistory(docId)
      .then(data => {
        setMessages(data.messages);
        setError("");
        setEvents(data.events ?? []);
        setCursor(data.nextCursor ?? null);
        setApplied(appliedIds(data.messages));
        applyPending(data.messages, docId, applyRef.current);
        scrollToBottom(listRef);
      })
      .catch(
        reason => active && setError(messageOf(reason, "Could not load agent")),
      )
      .finally(() => active && setLoadedDoc(docId));
    return () => {
      active = false;
    };
  }, [open, docId, applyRef]);
  return {
    messages,
    setMessages,
    error,
    setError,
    cursor,
    setCursor,
    events,
    listRef,
    stick,
    setStick,
    applied,
    loading: Boolean(open && docId) && loadedDoc !== docId,
  };
}

type InitialHistory = ReturnType<typeof useInitialHistory>;

function restoreOlderScroll(
  list: HTMLDivElement | null,
  previousHeight?: number,
) {
  requestAnimationFrame(() => {
    if (list) list.scrollTop += list.scrollHeight - (previousHeight ?? 0);
  });
}

function useOlderHistory(docId: string | undefined, history: InitialHistory) {
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const loadingRef = React.useRef(false);
  const loadOlder = async () => {
    if (!docId) return;
    const cursor = history.cursor;
    if (!cursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoadingOlder(true);
    const list = history.listRef.current;
    const height = list?.scrollHeight;
    try {
      const data = await loadHistory(docId, cursor);
      history.setMessages(current => [...data.messages, ...current]);
      history.setCursor(data.nextCursor as number | null);
      restoreOlderScroll(list, height);
    } catch (reason) {
      history.setError(
        reason instanceof Error ? reason.message : "Could not load older",
      );
    } finally {
      loadingRef.current = false;
      setLoadingOlder(false);
    }
  };
  return { loadOlder, loadingOlder, hasMore: Boolean(history.cursor) };
}

function useAgentHistory(
  docId: string | undefined,
  open: boolean,
  onApply: (actions: IAgentAction[]) => void,
) {
  const history = useInitialHistory(docId, open, onApply);
  const older = useOlderHistory(docId, history);
  const liveEvents = useAgentEvents(docId, open);
  const events = React.useMemo(
    () => mergeAgentEvents(history.events, liveEvents),
    [history.events, liveEvents],
  );
  return { ...history, ...older, events, docId };
}

const agentSocketUrl = (docId: string) => {
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/api/docs/${encodeURIComponent(docId)}/agent/socket`;
};

function useEventBuffer(docId: string | undefined) {
  const [state, setState] = React.useState<IEventBuffer>({ events: [] });
  const append = React.useCallback(
    (incoming: AgentEvent[]) => {
      setState(current => mergeLiveEvents(current, docId ?? "", incoming));
    },
    [docId],
  );
  return { events: eventsForDoc(state, docId), append };
}

function useAgentEvents(docId: string | undefined, open: boolean) {
  const { events, append } = useEventBuffer(docId);
  const lastSeq = React.useRef(0);
  React.useEffect(() => {
    if (!open || !docId) return;
    lastSeq.current = 0;
    let active = true;
    let socket: WebSocket | null = null;
    let retryTimer: number | null = null;
    let retry = 0;
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(agentSocketUrl(docId));
      socket.addEventListener("open", () => {
        retry = 0;
        socket?.send(JSON.stringify({ after: lastSeq.current }));
      });
      socket.addEventListener("message", event => {
        try {
          const data = JSON.parse(String(event.data)) as {
            type?: string;
            event?: AgentEvent;
          };
          if (data.type === "event" && data.event) {
            const fresh = [data.event].filter(
              item => item.seq > lastSeq.current,
            );
            if (!fresh.length) return;
            lastSeq.current = fresh[0]!.seq;
            append(fresh);
          }
        } catch {
          // Ignore malformed socket frames.
        }
      });
      socket.addEventListener("close", () => {
        if (!active) return;
        retry = Math.min(retry + 1, 5);
        retryTimer = window.setTimeout(connect, 500 * 2 ** retry);
      });
    };
    connect();
    return () => {
      active = false;
      socket?.close();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [open, docId, append]);
  return events;
}

async function abortAgent(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/abort`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not stop agent"));
  }
}

async function steerAgent(docId: string, message: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/steer`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not steer agent"));
  }
}

function useAgentControls(
  docId: string | undefined,
  busy: boolean,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const stopping = React.useRef(false);
  const stop = async () => {
    if (!docId || !busy || stopping.current) return;
    stopping.current = true;
    setError("");
    try {
      await abortAgent(docId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not stop agent",
      );
    } finally {
      stopping.current = false;
    }
  };

  const steering = React.useRef(false);
  const steer = async (text: string) => {
    if (!docId || !text.trim() || !busy || steering.current) return;
    steering.current = true;
    const message = text.trim();
    setMessages(current => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "user",
        text: message,
        actions: [],
        createdAt: Date.now(),
      },
    ]);
    try {
      await steerAgent(docId, message);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not steer agent",
      );
    } finally {
      steering.current = false;
    }
  };

  return { stop, steer };
}

function useAgentChat(
  docId: string | undefined,
  context: string,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
  onApply: (actions: IAgentAction[]) => void,
) {
  const [busy, setBusy] = React.useState(false);
  const [startedAt, setStartedAt] = React.useState(0);
  const [applied, setApplied] = React.useState<Set<string>>(new Set());
  const sending = React.useRef(false);

  const send = async (text: string, attachments: AgentAttachment[] = []) => {
    if (!docId || sending.current) return;
    if (!text.trim() && !attachments.length) return;
    sending.current = true;
    setBusy(true);
    setStartedAt(Date.now());
    setError("");
    const user: AgentMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: text.trim(),
      actions: [],
      attachments,
      createdAt: Date.now(),
    };
    setMessages(current => [...current, user]);
    try {
      const reply = await askAgent(docId, text.trim(), context, attachments);
      setMessages(current => [...current, reply]);
      onApply(reply.actions);
      setApplied(current => new Set(current).add(reply.id));
      void markApplied(docId, reply.id);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Agent request failed",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return { busy, startedAt, applied, setApplied, send };
}

function SubagentCard({ event }: { event: AgentEvent }) {
  const data = event.data as {
    id: string;
    title: string;
    status: string;
    result?: string;
  };
  return (
    <details
      className="board-agent-subagent"
      data-status={data.status}
      key={`${event.seq}-${data.id}`}
    >
      <summary>
        <span>↳ {data.title}</span>
        <span>{data.status}</span>
      </summary>
      {data.result ? <pre>{data.result}</pre> : null}
    </details>
  );
}

function ToolCard({ event }: { event: AgentEvent }) {
  const data = event.data as ToolEvent;
  const input = toolInputText(data.input);
  return (
    <details
      className="board-agent-tool"
      data-status={data.status}
      key={`${event.seq}-${data.callId}`}
    >
      <summary>
        <span>{data.name}</span>
        <span className="board-agent-tool-status">{data.status}</span>
      </summary>
      {data.input !== undefined ? <pre>{input}</pre> : null}
      {data.output ? <pre>{data.output}</pre> : null}
    </details>
  );
}

const mergedTools = (events: AgentEvent[]) => {
  const tools = new Map<string, ToolEvent>();
  for (const event of events) {
    if (event.kind !== "tool") continue;
    const data = event.data as ToolEvent;
    tools.set(data.callId, { ...tools.get(data.callId), ...data });
  }
  return [...tools.values()];
};

const mergedSubagents = (events: AgentEvent[]) => {
  const agents = new Map<string, AgentEvent>();
  for (const event of events) {
    if (event.kind !== "subagent") continue;
    const data = event.data as { id: string };
    agents.set(data.id, event);
  }
  return [...agents.values()];
};

const traceIsActive = (tools: ToolEvent[], subagents: AgentEvent[]) =>
  tools.some(tool => tool.status === "running") ||
  subagents.some(
    event => (event.data as { status?: string }).status === "running",
  );

const traceSummary = (
  tools: ToolEvent[],
  subagents: AgentEvent[],
  hasReasoning: boolean,
) =>
  [
    tools.length ? `${tools.length} tool${tools.length === 1 ? "" : "s"}` : "",
    subagents.length
      ? `${subagents.length} subagent${subagents.length === 1 ? "" : "s"}`
      : "",
    hasReasoning ? "reasoning" : "",
  ]
    .filter(Boolean)
    .join(" · ");

function TraceBody({
  tools,
  subagents,
  reasoning,
}: {
  tools: ToolEvent[];
  subagents: AgentEvent[];
  reasoning?: AgentEvent;
}) {
  return (
    <div className="board-agent-trace-body">
      {reasoning ? (
        <details className="board-agent-reasoning">
          <summary>Reasoning</summary>
          <p>{String((reasoning.data as { text?: string }).text ?? "")}</p>
        </details>
      ) : null}
      {subagents.map(event => (
        <SubagentCard
          key={`${event.seq}-${(event.data as { id: string }).id}`}
          event={event}
        />
      ))}
      {tools.map(tool => (
        <ToolCard
          key={tool.callId}
          event={{ seq: 0, kind: "tool", data: tool, createdAt: 0 }}
        />
      ))}
    </div>
  );
}

const traceTitle = (active: boolean, runningTool?: ToolEvent) =>
  active ? (runningTool ? runningTool.name : "Working") : "Activity";

const traceDetail = (
  active: boolean,
  runningTool: ToolEvent | undefined,
  tools: ToolEvent[],
  subagents: AgentEvent[],
  hasReasoning: boolean,
) =>
  active && runningTool
    ? "running"
    : traceSummary(tools, subagents, hasReasoning);

function TraceActivity({
  events,
  busy,
}: {
  events: AgentEvent[];
  busy: boolean;
}) {
  const tools = mergedTools(events);
  const subagents = mergedSubagents(events);
  const reasoning = events.filter(event => event.kind === "reasoning").at(-1);
  if (!tools.length && !subagents.length && !reasoning) return null;
  const active = busy || traceIsActive(tools, subagents);
  const runningTool = tools.find(tool => tool.status === "running");
  return (
    <details className="board-agent-trace" data-active={active}>
      <summary>
        <span>{traceTitle(active, runningTool)}</span>
        <span>
          {traceDetail(
            active,
            runningTool,
            tools,
            subagents,
            Boolean(reasoning),
          )}
        </span>
      </summary>
      <TraceBody tools={tools} subagents={subagents} reasoning={reasoning} />
    </details>
  );
}

function inlineParts(text: string) {
  return splitInline(text).map((part, index) => {
    if (part.kind === "bold") {
      return <strong key={index}>{part.text}</strong>;
    }
    if (part.kind === "code") {
      return <code key={index}>{part.text}</code>;
    }
    if (part.kind === "link") {
      return (
        <a
          key={index}
          href={part.text}
          target="_blank"
          rel="noopener noreferrer"
        >
          {part.text}
        </a>
      );
    }
    return <React.Fragment key={index}>{part.text}</React.Fragment>;
  });
}

function LinkedText({ text }: { text: string }) {
  const readable = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*]\s+/gm, "• ")
    .replace(/^\d+\.\s+/gm, "• ");
  return <p>{inlineParts(readable)}</p>;
}

function CopyMessageButton({ text }: { text: string }) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const resetTimer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    },
    [],
  );
  const copy = async () => {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch {
      ok = false;
    }
    setState(ok ? "copied" : "failed");
    if (resetTimer.current !== null) {
      window.clearTimeout(resetTimer.current);
    }
    resetTimer.current = window.setTimeout(() => {
      resetTimer.current = null;
      setState("idle");
    }, 1_200);
  };
  const label =
    state === "copied"
      ? "Message copied"
      : state === "failed"
        ? "Copy failed"
        : "Copy message";
  return (
    <button
      type="button"
      className="board-agent-copy"
      aria-label={label}
      data-copied={state === "copied" ? "" : undefined}
      data-failed={state === "failed" ? "" : undefined}
      onClick={() => void copy()}
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Failed" : "Copy"}
    </button>
  );
}

function AgentMessageItem({
  docId,
  message,
  applied,
}: {
  docId?: string;
  message: AgentMessage;
  applied: boolean;
}) {
  return (
    <article
      className="board-agent-message"
      data-role={message.role}
      key={message.id}
    >
      <LinkedText text={message.text} />
      {message.role === "assistant" && message.text ? (
        <CopyMessageButton text={message.text} />
      ) : null}
      <AttachmentChips docId={docId} attachments={message.attachments ?? []} />
      <Proposals actions={message.actions} applied={applied} />
    </article>
  );
}

function AgentTurnItem({
  docId,
  turn,
  applied,
  busy,
}: {
  docId?: string;
  turn: IAgentTurn<AgentMessage>;
  applied: Set<string>;
  busy: boolean;
}) {
  return (
    <section className="board-agent-turn">
      {turn.user ? (
        <AgentMessageItem
          docId={docId}
          message={turn.user}
          applied={applied.has(turn.user.id)}
        />
      ) : null}
      <TraceActivity events={turn.events} busy={busy && !turn.assistant} />
      {turn.assistant ? (
        <AgentMessageItem
          docId={docId}
          message={turn.assistant}
          applied={applied.has(turn.assistant.id)}
        />
      ) : null}
    </section>
  );
}

function MessageItems({
  docId,
  messages,
  events,
  applied,
  busy,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  applied: Set<string>;
  busy: boolean;
}) {
  return groupAgentTurns(messages, events).map((turn, index) => (
    <AgentTurnItem
      key={turn.user?.id ?? turn.assistant?.id ?? `turn-${index}`}
      docId={docId}
      turn={turn}
      applied={applied}
      busy={busy}
    />
  ));
}

function LoadOlder({
  loading,
  onLoad,
}: {
  loading: boolean;
  onLoad: () => void;
}) {
  return (
    <button
      type="button"
      className="board-agent-load-older"
      disabled={loading}
      onClick={onLoad}
    >
      {loading ? "Loading earlier…" : "Load earlier messages"}
    </button>
  );
}

function EmptyMessages() {
  return (
    <div className="board-agent-empty">
      <p>Ask about the board or describe a change.</p>
      <span>“Group these ideas into a plan.”</span>
    </div>
  );
}

function MessageListHeader({
  empty,
  loading,
  hasMore,
  loadingOlder,
  onLoadOlder,
}: {
  empty: boolean;
  loading: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}) {
  return (
    <>
      {loading ? (
        <div className="board-agent-empty" role="status">
          <p>Loading conversation…</p>
        </div>
      ) : empty ? (
        <EmptyMessages />
      ) : null}
      {hasMore ? (
        <LoadOlder loading={loadingOlder} onLoad={onLoadOlder} />
      ) : null}
    </>
  );
}

const handleListScroll = (
  event: React.UIEvent<HTMLDivElement>,
  hasMore: boolean,
  loadingOlder: boolean,
  onLoadOlder: () => void,
  onStick: (value: boolean) => void,
) => {
  const element = event.currentTarget;
  onStick(element.scrollHeight - element.scrollTop - element.clientHeight < 40);
  if (element.scrollTop < 60 && hasMore && !loadingOlder) onLoadOlder();
};

function useAutoScroll(
  listRef: React.RefObject<HTMLDivElement | null>,
  stick: React.RefObject<boolean>,
  events: AgentEvent[],
  messages: AgentMessage[],
  stream?: { text?: string },
) {
  React.useEffect(() => {
    const element = listRef.current;
    if (!element || !stick.current) return;
    element.scrollTop = element.scrollHeight;
    // refs are stable; the event list is the real trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [events, messages, stream, listRef, stick]);
}

function AgentMessageBody({
  docId,
  messages,
  events,
  stream,
  busy,
  applied,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  stream?: { text?: string; thinking?: string };
  busy: boolean;
  applied: Set<string>;
}) {
  return (
    <>
      <MessageItems
        docId={docId}
        messages={messages}
        events={events}
        applied={applied}
        busy={busy}
      />
      {stream ? <StreamingMessage stream={stream} /> : null}
    </>
  );
}

function AgentMessageList({
  docId,
  messages,
  events,
  stream,
  busy,
  applied,
  loading,
  hasMore,
  loadingOlder,
  onLoadOlder,
  listRef,
  onStick,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  stream?: { text?: string; thinking?: string };
  busy: boolean;
  applied: Set<string>;
  loading: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  listRef: React.RefObject<HTMLDivElement | null>;
  onStick: (value: boolean) => void;
}) {
  return (
    <div
      className="board-agent-messages"
      role="log"
      aria-live="polite"
      ref={listRef}
      onScroll={event =>
        handleListScroll(event, hasMore, loadingOlder, onLoadOlder, onStick)
      }
    >
      <MessageListHeader
        empty={!messages.length}
        loading={loading}
        hasMore={hasMore}
        loadingOlder={loadingOlder}
        onLoadOlder={onLoadOlder}
      />
      <AgentMessageBody
        {...{ docId, messages, events, stream, busy, applied }}
      />
    </div>
  );
}

function useAttachmentUpload(
  docId: string | undefined,
  count: number,
  setAttachments: React.Dispatch<React.SetStateAction<AgentAttachment[]>>,
  onError: (message: string) => void,
) {
  const [uploading, setUploading] = React.useState(false);
  const uploadingRef = React.useRef(false);
  const addFiles = async (files: FileList | null) => {
    if (!docId || !files?.length || uploadingRef.current) return;
    const remaining = Math.max(0, 5 - count);
    if (!remaining) {
      onError("You can attach up to 5 files.");
      return;
    }
    uploadingRef.current = true;
    onError("");
    setUploading(true);
    try {
      const uploaded = await Promise.all(
        [...files]
          .slice(0, remaining)
          .map(file => uploadAttachment(docId, file)),
      );
      setAttachments(current => [
        ...current,
        ...uploaded.map(result => result.attachment),
      ]);
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Could not upload attachment",
      );
    } finally {
      uploadingRef.current = false;
      setUploading(false);
    }
  };
  return { uploading, addFiles };
}

function useComposer(
  docId: string | undefined,
  busy: boolean,
  onSend: (text: string, attachments: AgentAttachment[]) => Promise<void>,
  onSteer: (text: string) => Promise<void>,
  onError: (message: string) => void,
) {
  const [draft, setDraft] = React.useState("");
  const [attachments, setAttachments] = React.useState<AgentAttachment[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { uploading, addFiles } = useAttachmentUpload(
    docId,
    attachments.length,
    setAttachments,
    onError,
  );
  const submit = () => {
    const text = draft.trim();
    if ((!text && !attachments.length) || uploading) return;
    if (busy && !text) return;
    setDraft("");
    if (busy) {
      void onSteer(text);
      return;
    }
    const files = attachments;
    setAttachments([]);
    void onSend(text, files);
  };
  return {
    draft,
    setDraft,
    attachments,
    setAttachments,
    uploading,
    inputRef,
    addFiles,
    submit,
  };
}

function ComposerActions({
  inputRef,
  uploading,
  busy,
  hasContent,
  onFiles,
  onPick,
  onSubmit,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  uploading: boolean;
  busy: boolean;
  hasContent: boolean;
  onFiles: (files: FileList | null) => void;
  onPick: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="board-agent-composer-actions">
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={event => {
          onFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <button type="button" disabled={uploading || busy} onClick={onPick}>
        {uploading ? "Uploading…" : "+ File"}
      </button>
      <button
        type="button"
        disabled={!hasContent || uploading}
        onClick={onSubmit}
      >
        {busy ? "Steer" : "Send"}
      </button>
    </div>
  );
}

function ComposerTextarea({
  draft,
  setDraft,
  submit,
  onFiles,
}: {
  draft: string;
  setDraft: (value: string) => void;
  submit: () => void;
  onFiles: (files: FileList) => void;
}) {
  return (
    <textarea
      value={draft}
      onChange={event => setDraft(event.target.value)}
      placeholder="Ask about the board, or describe a change…"
      rows={3}
      maxLength={32_000}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          submit();
        }
      }}
      onPaste={event => {
        if (event.clipboardData.files.length) {
          event.preventDefault();
          onFiles(event.clipboardData.files);
        }
      }}
    />
  );
}

function ComposerAttachments({
  docId,
  attachments,
  setAttachments,
}: {
  docId?: string;
  attachments: AgentAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<AgentAttachment[]>>;
}) {
  return (
    <AttachmentChips
      docId={docId}
      attachments={attachments}
      onRemove={id =>
        setAttachments(current => current.filter(item => item.id !== id))
      }
    />
  );
}

function AgentComposer({
  busy,
  docId,
  onSend,
  onSteer,
  onError,
}: {
  busy: boolean;
  docId?: string;
  onSend: (text: string, attachments: AgentAttachment[]) => Promise<void>;
  onSteer: (text: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const {
    draft,
    setDraft,
    attachments,
    setAttachments,
    uploading,
    inputRef,
    addFiles,
    submit,
  } = useComposer(docId, busy, onSend, onSteer, onError);
  return (
    <form className="board-agent-composer">
      <ComposerAttachments
        docId={docId}
        attachments={attachments}
        setAttachments={setAttachments}
      />
      <ComposerTextarea
        draft={draft}
        setDraft={setDraft}
        submit={submit}
        onFiles={files => void addFiles(files)}
      />
      <ComposerActions
        inputRef={inputRef}
        uploading={uploading}
        busy={busy}
        hasContent={Boolean(draft.trim() || attachments.length)}
        onFiles={files => void addFiles(files)}
        onPick={() => inputRef.current?.click()}
        onSubmit={submit}
      />
    </form>
  );
}

function CompactIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="4" rx="1.5" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <path d="M10 14h4" />
    </svg>
  );
}

function AgentHeader({
  onClose,
  onCompact,
  compacting,
  busy,
  onStop,
}: {
  onClose: () => void;
  onCompact: () => void;
  compacting: boolean;
  busy: boolean;
  onStop: () => void;
}) {
  return (
    <header>
      <div>
        <h2>Board agent</h2>
        <span>Reads the board and applies edits.</span>
      </div>
      <div className="board-agent-header-actions">
        {busy ? (
          <button type="button" className="board-agent-stop" onClick={onStop}>
            Stop
          </button>
        ) : null}
        <button
          type="button"
          className="board-agent-compact"
          disabled={compacting}
          aria-label={compacting ? "Compacting context" : "Compact context"}
          title={compacting ? "Compacting…" : "Compact context"}
          onClick={onCompact}
        >
          {compacting ? "…" : <CompactIcon />}
        </button>
        <button type="button" aria-label="Close agent" onClick={onClose}>
          ×
        </button>
      </div>
    </header>
  );
}

function useCompact(
  docId: string | undefined,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const [compacting, setCompacting] = React.useState(false);
  const compact = async () => {
    if (!docId || compacting) return;
    setCompacting(true);
    setError("");
    try {
      await compactAgent(docId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not compact context",
      );
    } finally {
      setCompacting(false);
    }
  };
  return { compacting, compact };
}

function AgentPanelFooter({
  history,
  events,
  chat,
  controls,
  busy,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  busy: boolean;
  onRetry: () => void;
}) {
  const latest = latestSuggestionChips(history.messages, events);
  return (
    <>
      {history.error ? (
        <div className="board-agent-error" role="alert">
          <span>{history.error}</span>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : null}
      <SuggestionBar
        suggestions={latest.length ? latest : FALLBACK_SUGGESTIONS}
        disabled={busy}
        onPick={text => void chat.send(text, [])}
      />
      <AgentComposer
        busy={busy}
        docId={history.docId}
        onSend={(text, attachments) => chat.send(text, attachments)}
        onSteer={text => controls.steer(text)}
        onError={history.setError}
      />
    </>
  );
}

function StreamingMessage({
  stream,
}: {
  stream: { text?: string; thinking?: string };
}) {
  return (
    <article
      className="board-agent-message board-agent-stream"
      data-role="assistant"
    >
      <LinkedText text={stream.text ?? ""} />
      {stream.thinking ? (
        <details className="board-agent-reasoning">
          <summary>Reasoning</summary>
          <p>{stream.thinking}</p>
        </details>
      ) : null}
    </article>
  );
}

const usePanelAutoScroll = (
  history: ReturnType<typeof useAgentHistory>,
  events: AgentEvent[],
  stream?: { text?: string },
) =>
  useAutoScroll(
    history.listRef,
    history.stick,
    events,
    history.messages,
    stream,
  );

const currentStream = (
  events: AgentEvent[],
  chat: { busy: boolean; startedAt: number },
) => {
  const delta = events.filter(event => event.kind === "delta").slice(-1)[0];
  return chat.busy && delta && delta.createdAt >= chat.startedAt
    ? (delta.data as { text?: string; thinking?: string })
    : undefined;
};

function AgentPanelBody({
  history,
  events,
  chat,
  controls,
  busy,
  startedAt,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  busy: boolean;
  startedAt: number;
  onRetry: () => void;
}) {
  return (
    <>
      <AgentMessageList
        {...{
          docId: history.docId,
          messages: history.messages,
          events,
          stream: currentStream(events, { busy, startedAt }),
          busy,
          loading: history.loading,
          hasMore: history.hasMore,
          loadingOlder: history.loadingOlder,
          onLoadOlder: () => void history.loadOlder(),
          applied: chat.applied,
          listRef: history.listRef,
          onStick: history.setStick,
        }}
      />
      <AgentPanelFooter
        history={history}
        events={events}
        chat={chat}
        controls={controls}
        busy={busy}
        onRetry={onRetry}
      />
    </>
  );
}

function AgentPanelView({
  history,
  events,
  chat,
  controls,
  compacting,
  compact,
  onClose,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  compacting: boolean;
  compact: () => Promise<void>;
  onClose: () => void;
  onRetry: () => void;
}) {
  useEscapeClose(onClose, { ignoreEditable: true });
  const busy = chat.busy || isAgentRunning(events);
  const startedAt = chat.busy ? chat.startedAt : latestRunStartedAt(events);
  const stream = currentStream(events, { busy, startedAt });
  usePanelAutoScroll(history, events, stream);
  return (
    <aside
      className="board-agent-pane"
      aria-label="Board agent"
      aria-busy={history.loading}
    >
      <AgentHeader
        onClose={onClose}
        onCompact={() => void compact()}
        compacting={compacting}
        busy={busy}
        onStop={() => void controls.stop()}
      />
      <AgentPanelBody
        history={history}
        events={events}
        chat={chat}
        controls={controls}
        busy={busy}
        startedAt={startedAt}
        onRetry={onRetry}
      />
    </aside>
  );
}

export function AgentPanel({
  open,
  docId,
  context,
  onClose,
  onApply,
  onRetry,
}: {
  open: boolean;
  docId?: string;
  context: string;
  onClose: () => void;
  onApply: (actions: IAgentAction[]) => void;
  onRetry: () => void;
}) {
  const history = useAgentHistory(docId, open, onApply);
  const chat = useAgentChat(
    docId,
    context,
    history.setMessages,
    history.setError,
    onApply,
  );
  const controls = useAgentControls(
    docId,
    chat.busy || isAgentRunning(history.events),
    history.setMessages,
    history.setError,
  );
  const { compacting, compact } = useCompact(docId, history.setError);
  React.useEffect(() => {
    const add = chat.setApplied;
    add(current => new Set([...current, ...history.applied]));
  }, [history.applied, chat.setApplied]);
  if (!open) return null;
  return (
    <AgentPanelView
      history={history}
      events={history.events}
      chat={chat}
      controls={controls}
      compacting={compacting}
      compact={compact}
      onClose={onClose}
      onRetry={onRetry}
    />
  );
}
