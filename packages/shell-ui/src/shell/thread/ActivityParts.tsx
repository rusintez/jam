import * as React from "react";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
} from "@/components/ai-elements/chain-of-thought";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai-elements/reasoning";
import { Terminal } from "@/components/ai-elements/terminal";
import { StackTraceCard } from "./StackTraceCard";
import { TestResultsCard } from "./TestResultsCard";
import { parseStackTrace } from "../engine/stack-trace";
import { parseTestResults } from "../engine/test-results";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type IToolState,
} from "@/components/ai-elements/tool";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import { BrainIcon, ChevronDownIcon } from "lucide-react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { friendlyThought, friendlyToolLabel } from "../engine/friendly";

export type IActivityPart = Extract<IMessagePart, { type: "thought" | "tool" }>;

export const isActivityPart = (part: IMessagePart): part is IActivityPart =>
  part.type === "thought" || part.type === "tool";

const toolStatusText = (
  status: Extract<IMessagePart, { type: "tool" }>["status"],
) => {
  if (status === "running") return "Working…";
  if (status === "error") return "Couldn’t finish";
  return "";
};

export function ThoughtPart({
  part,
}: {
  part: Extract<IMessagePart, { type: "thought" }>;
}) {
  const label = friendlyThought(part.text, part.status);
  return (
    <Reasoning
      className="shell-activity shell-thought"
      data-status={part.status}
      isStreaming={part.status === "streaming"}
    >
      <ReasoningTrigger className="shell-activity-trigger">
        <span className="shell-activity-icon" aria-hidden="true">
          <BrainIcon size={16} />
        </span>
        <span className="shell-activity-label">
          <span>
            {part.status === "streaming" ? (
              <Shimmer>{label.title}</Shimmer>
            ) : (
              label.title
            )}
          </span>
          {label.detail ? (
            <span className="shell-activity-snippet">· {label.detail}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={16}
          aria-hidden="true"
        />
      </ReasoningTrigger>
      <ReasoningContent className="shell-activity-panel">
        {part.text}
      </ReasoningContent>
    </Reasoning>
  );
}

const toolStateOf = (
  status: Extract<IMessagePart, { type: "tool" }>["status"],
): IToolState => {
  if (status === "running") return "input-available";
  if (status === "error") return "output-error";
  return "output-available";
};

type IToolMessagePart = Extract<IMessagePart, { type: "tool" }>;

function SandboxToolDetails({ part }: { part: IToolMessagePart }) {
  const output = part.output ?? "";
  const parsedTests = React.useMemo(() => parseTestResults(output), [output]);
  const parsedStack = React.useMemo(() => parseStackTrace(output), [output]);
  const structured = parsedTests ?? parsedStack;
  return (
    <ToolContent className="shell-tool-details">
      {part.input ? <ToolInput input={part.input} /> : null}
      {structured ? (
        <>
          {parsedTests ? (
            <TestResultsCard run={parsedTests} />
          ) : (
            <StackTraceCard trace={parsedStack?.raw ?? output} />
          )}
          <details className="shell-test-raw">
            <summary>Raw output</summary>
            <Terminal output={output} isStreaming={part.status === "running"} />
          </details>
        </>
      ) : (
        <Terminal output={output} isStreaming={part.status === "running"} />
      )}
    </ToolContent>
  );
}

function GeneralToolDetails({ part }: { part: IToolMessagePart }) {
  return (
    <ToolContent className="shell-tool-details">
      {part.input ? <ToolInput input={part.input} /> : null}
      {part.output ? (
        <ToolOutput
          output={part.output}
          errorText={part.status === "error" ? part.output : undefined}
        />
      ) : null}
      {!part.input && !part.output ? (
        <p className="shell-tool-empty">No extra details.</p>
      ) : null}
    </ToolContent>
  );
}

function ToolDetails({ part }: { part: IToolMessagePart }) {
  if (part.name === "sandbox_exec" && part.output) {
    return <SandboxToolDetails part={part} />;
  }
  return <GeneralToolDetails part={part} />;
}

export function ToolPart({
  part,
}: {
  part: Extract<IMessagePart, { type: "tool" }>;
}) {
  return (
    <Tool className="shell-activity shell-tool" data-status={part.status}>
      <ToolHeader
        title={friendlyToolLabel(part.name, part.input, part.status)}
        state={toolStateOf(part.status)}
      />
      <ToolDetails part={part} />
    </Tool>
  );
}
type IActivitySummary = {
  label: React.ReactNode;
  status: string;
  statusKind: "running" | "error" | "done";
};

const lastActivitySummary = (last: IActivityPart): IActivitySummary => {
  if (last.type === "thought") {
    const thought = friendlyThought(last.text, last.status);
    const streaming = last.status === "streaming";
    return {
      label: (
        <>
          <span>{thought.title}</span>
          {thought.detail ? (
            <span className="shell-activity-snippet">· {thought.detail}</span>
          ) : null}
        </>
      ),
      status: streaming ? "Working…" : "",
      statusKind: streaming ? "running" : "done",
    };
  }
  const status = toolStatusText(last.status);
  return {
    label: friendlyToolLabel(last.name, last.input, last.status),
    status,
    statusKind:
      last.status === "running"
        ? "running"
        : last.status === "error"
          ? "error"
          : "done",
  };
};

export function ActivityGroup({ parts }: { parts: readonly IActivityPart[] }) {
  const last = parts[parts.length - 1];
  if (!last) return null;
  const summary = lastActivitySummary(last);
  return (
    <ChainOfThought
      className="shell-activity shell-activity-group"
      data-status={
        summary.statusKind === "done" ? undefined : summary.statusKind
      }
    >
      <ChainOfThoughtHeader className="shell-activity-trigger">
        <span className="shell-activity-label">{summary.label}</span>
        {summary.status ? (
          <span className="shell-activity-status">
            <span className="shell-activity-dot" aria-hidden="true" />
            {summary.statusKind === "running" ? (
              <Shimmer>{summary.status}</Shimmer>
            ) : (
              summary.status
            )}
          </span>
        ) : null}
        <span className="shell-activity-count">{parts.length} steps</span>
      </ChainOfThoughtHeader>
      <ChainOfThoughtContent className="shell-activity-group-panel">
        <div className="shell-activity-steps">
          {parts.map((part, index) =>
            part.type === "thought" ? (
              <ThoughtPart key={`thought-${index}`} part={part} />
            ) : (
              <ToolPart key={`tool-${part.callId}-${index}`} part={part} />
            ),
          )}
        </div>
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}
