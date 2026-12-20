import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Terminal } from "@/components/ai-elements/terminal";
import { StackTraceCard } from "./StackTraceCard";
import { TestResultsCard } from "./TestResultsCard";
import { parseStackTrace } from "../engine/stack-trace";
import { parseTestResults } from "../engine/test-results";
import { ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import {
  BrainIcon,
  CheckCircleIcon,
  ClockIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { friendlyThought, friendlyToolLabel } from "../engine/friendly";
import { MarkdownBlocks } from "./markdown-blocks";

type IToolMessagePart = Extract<IMessagePart, { type: "tool" }>;

export const ToolStatus = ({
  status,
}: {
  status: IToolMessagePart["status"];
}) => {
  if (status === "running") {
    return (
      <>
        <ClockIcon size={13} aria-hidden="true" />
        <Shimmer>Running</Shimmer>
      </>
    );
  }
  if (status === "error") {
    return (
      <>
        <XCircleIcon size={13} aria-hidden="true" />
        Error
      </>
    );
  }
  return (
    <>
      <CheckCircleIcon size={13} aria-hidden="true" />
      Completed
    </>
  );
};

export function ActivityDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={nextOpen => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="shell-activity-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Activity details
          </DialogDescription>
        </DialogHeader>
        <div className="shell-activity-dialog-body">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export function ThoughtDetails({
  part,
}: {
  part: Extract<IMessagePart, { type: "thought" }>;
}) {
  const label = friendlyThought(part.text, part.status);
  return (
    <section className="shell-activity-detail">
      <div className="shell-activity-detail-head">
        <BrainIcon size={15} aria-hidden="true" />
        <span className="shell-activity-detail-title">{label.title}</span>
      </div>
      <div className="shell-activity-detail-body shell-markdown">
        <MarkdownBlocks markdown={part.text} />
      </div>
    </section>
  );
}

function SandboxToolDetails({ part }: { part: IToolMessagePart }) {
  const output = part.output ?? "";
  const parsedTests = React.useMemo(() => parseTestResults(output), [output]);
  const parsedStack = React.useMemo(() => parseStackTrace(output), [output]);
  const structured = parsedTests ?? parsedStack;
  return (
    <div className="shell-tool-details">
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
    </div>
  );
}

function GeneralToolDetails({ part }: { part: IToolMessagePart }) {
  return (
    <div className="shell-tool-details">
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
    </div>
  );
}

function ToolDetails({ part }: { part: IToolMessagePart }) {
  if (part.name === "sandbox_exec" && part.output) {
    return <SandboxToolDetails part={part} />;
  }
  return <GeneralToolDetails part={part} />;
}

export function ToolDetailsSection({ part }: { part: IToolMessagePart }) {
  return (
    <section className="shell-activity-detail">
      <div className="shell-activity-detail-head">
        <WrenchIcon size={15} aria-hidden="true" />
        <span className="shell-activity-detail-title">
          {friendlyToolLabel(part.name, part.input, part.status)}
        </span>
        <span className="shell-activity-status">
          <ToolStatus status={part.status} />
        </span>
      </div>
      <ToolDetails part={part} />
    </section>
  );
}
