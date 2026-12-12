import * as React from "react";
import type { IAgentEvent } from "../agent-turns";
import { toolInputText } from "../tool-input";

type AgentEvent = IAgentEvent;

type ToolEvent = {
  callId: string;
  name: string;
  status: "running" | "done" | "error";
  input?: unknown;
  output?: string;
};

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

export function TraceActivity({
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
