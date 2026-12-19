import * as React from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import {
  CalendarClockIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  PaperclipIcon,
  SearchIcon,
  SparklesIcon,
  TerminalIcon,
  WrenchIcon,
} from "lucide-react";
import { friendlyThought, friendlyToolLabel } from "../engine/friendly";

export type IActivityPart = Extract<IMessagePart, { type: "thought" | "tool" }>;

export const isActivityPart = (part: IMessagePart): part is IActivityPart =>
  part.type === "thought" || part.type === "tool";

const TOOL_GLYPHS: Record<string, React.ReactNode> = {
  sandbox_exec: <TerminalIcon size={14} />,
  sandbox_read: <FileTextIcon size={14} />,
  sandbox_write: <FileTextIcon size={14} />,
  sandbox_list: <FileTextIcon size={14} />,
  sandbox_delete: <FileTextIcon size={14} />,
  web_search: <SearchIcon size={14} />,
  web_fetch: <GlobeIcon size={14} />,
  publish_artifact: <GlobeIcon size={14} />,
  expose_port: <GlobeIcon size={14} />,
  list_sites: <GlobeIcon size={14} />,
  remove_site: <GlobeIcon size={14} />,
  schedule_create: <CalendarClockIcon size={14} />,
  schedule_list: <CalendarClockIcon size={14} />,
  schedule_cancel: <CalendarClockIcon size={14} />,
  attach_file: <PaperclipIcon size={14} />,
  set_style_guide: <FileTextIcon size={14} />,
};

const toolGlyph = (name: string) =>
  TOOL_GLYPHS[name] ?? <WrenchIcon size={14} />;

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
    <Collapsible
      className="shell-activity shell-thought"
      data-status={part.status}
    >
      <CollapsibleTrigger>
        <span className="shell-activity-icon" aria-hidden="true">
          <SparklesIcon size={14} />
        </span>
        <span className="shell-activity-label">
          <span>{label.title}</span>
          {label.detail ? (
            <span className="shell-activity-snippet">· {label.detail}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="shell-activity-panel">
        <p>{part.text}</p>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ToolDetails({
  part,
}: {
  part: Extract<IMessagePart, { type: "tool" }>;
}) {
  return (
    <CollapsibleContent className="shell-tool-details">
      {part.input ? (
        <pre className="shell-tool-code">
          <span className="shell-tool-key">in</span>
          <span className="shell-tool-value">{part.input}</span>
        </pre>
      ) : null}
      {part.output ? (
        <pre className="shell-tool-code">
          <span className="shell-tool-key">out</span>
          <span className="shell-tool-value">{part.output}</span>
        </pre>
      ) : null}
      {!part.input && !part.output ? (
        <p className="shell-tool-empty">No extra details.</p>
      ) : null}
    </CollapsibleContent>
  );
}

export function ToolPart({
  part,
}: {
  part: Extract<IMessagePart, { type: "tool" }>;
}) {
  const statusText = toolStatusText(part.status);
  return (
    <Collapsible
      className="shell-activity shell-tool"
      data-status={part.status}
    >
      <CollapsibleTrigger>
        <span className="shell-activity-icon" aria-hidden="true">
          {toolGlyph(part.name)}
        </span>
        <span className="shell-activity-label">
          {friendlyToolLabel(part.name, part.input, part.status)}
        </span>
        {statusText ? (
          <span className="shell-activity-status">
            <span className="shell-activity-dot" aria-hidden="true" />
            {statusText}
          </span>
        ) : null}
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <ToolDetails part={part} />
    </Collapsible>
  );
}
type IActivitySummary = {
  icon: React.ReactNode;
  label: React.ReactNode;
  status: string;
  statusKind: "running" | "error" | "done";
};

const lastActivitySummary = (last: IActivityPart): IActivitySummary => {
  if (last.type === "thought") {
    const thought = friendlyThought(last.text, last.status);
    const streaming = last.status === "streaming";
    return {
      icon: <SparklesIcon size={14} />,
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
    icon: toolGlyph(last.name),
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
    <Collapsible
      className="shell-activity shell-activity-group"
      data-status={
        summary.statusKind === "done" ? undefined : summary.statusKind
      }
    >
      <CollapsibleTrigger>
        <span className="shell-activity-icon" aria-hidden="true">
          {summary.icon}
        </span>
        <span className="shell-activity-label">{summary.label}</span>
        {summary.status ? (
          <span className="shell-activity-status">
            <span className="shell-activity-dot" aria-hidden="true" />
            {summary.status}
          </span>
        ) : null}
        <span className="shell-activity-count">{parts.length} steps</span>
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="shell-activity-group-panel">
        <div className="shell-activity-steps">
          {parts.map((part, index) =>
            part.type === "thought" ? (
              <ThoughtPart key={`thought-${index}`} part={part} />
            ) : (
              <ToolPart key={`tool-${part.callId}-${index}`} part={part} />
            ),
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
