import * as React from "react";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import { BrainIcon, ChevronRightIcon, WrenchIcon } from "lucide-react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { friendlyThought, friendlyToolLabel } from "../engine/friendly";
import {
  ActivityDialog,
  ThoughtDetails,
  ToolDetailsSection,
  ToolStatus,
} from "./ActivityDetails";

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

type IActivityRowProps = {
  icon: React.ReactNode;
  label: React.ReactNode;
  status?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick: () => void;
};

function ActivityRow({
  icon,
  label,
  status,
  trailing,
  onClick,
}: IActivityRowProps) {
  return (
    <button
      type="button"
      className="shell-activity-trigger"
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <span className="shell-activity-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="shell-activity-label">{label}</span>
      {status ? <span className="shell-activity-status">{status}</span> : null}
      {trailing}
      <ChevronRightIcon
        className="shell-activity-chevron"
        size={16}
        aria-hidden="true"
      />
    </button>
  );
}

export function ThoughtPart({
  part,
}: {
  part: Extract<IMessagePart, { type: "thought" }>;
}) {
  const [open, setOpen] = React.useState(false);
  const label = friendlyThought(part.text, part.status);
  return (
    <div className="shell-activity shell-thought" data-status={part.status}>
      <ActivityRow
        icon={<BrainIcon size={16} />}
        label={
          <>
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
          </>
        }
        onClick={() => setOpen(true)}
      />
      {open ? (
        <ActivityDialog title="Thought" onClose={() => setOpen(false)}>
          <ThoughtDetails part={part} />
        </ActivityDialog>
      ) : null}
    </div>
  );
}

export function ToolPart({
  part,
}: {
  part: Extract<IMessagePart, { type: "tool" }>;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="shell-activity shell-tool" data-status={part.status}>
      <ActivityRow
        icon={<WrenchIcon size={16} />}
        label={friendlyToolLabel(part.name, part.input, part.status)}
        status={<ToolStatus status={part.status} />}
        onClick={() => setOpen(true)}
      />
      {open ? (
        <ActivityDialog title="Tool call" onClose={() => setOpen(false)}>
          <ToolDetailsSection part={part} />
        </ActivityDialog>
      ) : null}
    </div>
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

function ActivityGroupDetails({
  parts,
  onClose,
}: {
  parts: readonly IActivityPart[];
  onClose: () => void;
}) {
  return (
    <ActivityDialog title="Activity" onClose={onClose}>
      <div className="shell-activity-dialog-steps">
        {parts.map((part, index) =>
          part.type === "thought" ? (
            <ThoughtDetails key={`thought-${index}`} part={part} />
          ) : (
            <ToolDetailsSection
              key={`tool-${part.callId}-${index}`}
              part={part}
            />
          ),
        )}
      </div>
    </ActivityDialog>
  );
}

export function ActivityGroup({ parts }: { parts: readonly IActivityPart[] }) {
  const [open, setOpen] = React.useState(false);
  const last = parts[parts.length - 1];
  if (!last) return null;
  const summary = lastActivitySummary(last);
  return (
    <div
      className="shell-activity shell-activity-group"
      data-status={
        summary.statusKind === "done" ? undefined : summary.statusKind
      }
    >
      <ActivityRow
        icon={<BrainIcon size={16} />}
        label={summary.label}
        status={
          summary.status ? (
            <>
              <span className="shell-activity-dot" aria-hidden="true" />
              {summary.statusKind === "running" ? (
                <Shimmer>{summary.status}</Shimmer>
              ) : (
                summary.status
              )}
            </>
          ) : null
        }
        trailing={
          <span className="shell-activity-count">{parts.length} steps</span>
        }
        onClick={() => setOpen(true)}
      />
      {open ? (
        <ActivityGroupDetails parts={parts} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  );
}
