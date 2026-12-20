import * as React from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "cn";
import { Shimmer } from "./shimmer";
import {
  CheckCircleIcon,
  ChevronDownIcon,
  CircleIcon,
  ClockIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";

export type IToolState =
  | "input-streaming"
  | "input-available"
  | "output-available"
  | "output-error"
  | "approval-requested"
  | "approval-responded"
  | "output-denied";

export function Tool({
  className,
  ...props
}: React.ComponentProps<typeof Collapsible>) {
  return (
    <Collapsible
      className={cn("group not-prose w-full", className)}
      {...props}
    />
  );
}

const statusLabels: Record<IToolState, string> = {
  "input-streaming": "Pending",
  "input-available": "Running",
  "output-available": "Completed",
  "output-error": "Error",
  "approval-requested": "Awaiting Approval",
  "approval-responded": "Responded",
  "output-denied": "Denied",
};

const statusIcons: Record<IToolState, React.ReactNode> = {
  "input-streaming": <CircleIcon className="size-3.5" />,
  "input-available": <ClockIcon className="size-3.5 animate-pulse" />,
  "output-available": <CheckCircleIcon className="size-3.5 text-green-600" />,
  "output-error": <XCircleIcon className="size-3.5 text-red-600" />,
  "approval-requested": <ClockIcon className="size-3.5 text-yellow-600" />,
  "approval-responded": <CheckCircleIcon className="size-3.5 text-blue-600" />,
  "output-denied": <XCircleIcon className="size-3.5 text-orange-600" />,
};

export function ToolHeader({
  className,
  title,
  state,
  ...props
}: Omit<
  React.ComponentProps<typeof CollapsibleTrigger>,
  "children" | "title"
> & {
  title?: React.ReactNode;
  state: IToolState;
}) {
  return (
    <CollapsibleTrigger
      className={cn(
        "flex w-full items-center gap-2 text-muted-foreground text-sm transition-colors hover:text-foreground",
        className,
      )}
      {...props}
    >
      <WrenchIcon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate font-normal text-left">
        {title}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs">
        {statusIcons[state]}
        {state === "input-streaming" ||
        state === "input-available" ||
        state === "approval-requested" ? (
          <Shimmer>{statusLabels[state]}</Shimmer>
        ) : (
          statusLabels[state]
        )}
      </span>
      <ChevronDownIcon className="ai-tool-chevron size-4 shrink-0 transition-transform" />
    </CollapsibleTrigger>
  );
}

export function ToolContent({
  className,
  ...props
}: React.ComponentProps<typeof CollapsibleContent>) {
  return (
    <CollapsibleContent
      className={cn(
        "space-y-3 text-popover-foreground outline-none",
        className,
      )}
      {...props}
    />
  );
}

const toolText = (value: unknown) => {
  if (typeof value === "string") return value;
  if (value === undefined || value === null) return "";
  return JSON.stringify(value, null, 2);
};

export function ToolInput({
  className,
  input,
  ...props
}: React.ComponentProps<"div"> & {
  input: unknown;
}) {
  const text = toolText(input);
  if (!text) return null;
  return (
    <div className={cn("space-y-2 overflow-hidden", className)} {...props}>
      <h4 className="font-medium text-muted-foreground text-xs">Parameters</h4>
      <pre className="ai-tool-pre">{text}</pre>
    </div>
  );
}

export function ToolOutput({
  className,
  output,
  errorText,
  ...props
}: React.ComponentProps<"div"> & {
  output: unknown;
  errorText?: string;
}) {
  if (!output && !errorText) return null;
  const text = toolText(output);
  const isError = Boolean(errorText);
  return (
    <div className={cn("space-y-2", className)} {...props}>
      <h4 className="font-medium text-muted-foreground text-xs">
        {isError ? "Error" : "Result"}
      </h4>
      <pre
        className={cn(
          "ai-tool-pre",
          isError
            ? "border border-destructive/30 bg-destructive/10 text-destructive"
            : "",
        )}
      >
        {text}
      </pre>
      {errorText && text !== errorText ? (
        <p className="text-destructive text-xs">{errorText}</p>
      ) : null}
    </div>
  );
}
