import * as React from "react";
import { cn } from "cn";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { useControllableValue } from "./use-controllable";
import {
  parseStackTrace,
  type IParsedStackTrace,
  type IStackFrame,
} from "@/shell/engine/stack-trace";

type IStackTraceContextValue = {
  trace: IParsedStackTrace;
  raw: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onFilePathClick?: (filePath: string, line?: number, column?: number) => void;
};

const StackTraceContext = React.createContext<IStackTraceContextValue | null>(
  null,
);

const useStackTrace = () => {
  const context = React.useContext(StackTraceContext);
  if (!context) {
    throw new Error("Stack trace components must be used within StackTrace");
  }
  return context;
};

const fallbackTrace = (raw: string): IParsedStackTrace => ({
  errorType: null,
  errorMessage: "Stack trace",
  frames: [],
  raw,
});

export type IStackTraceProps = React.ComponentProps<typeof Collapsible> & {
  trace: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onFilePathClick?: (filePath: string, line?: number, column?: number) => void;
};

export function StackTrace({
  trace,
  className,
  open,
  defaultOpen = false,
  onOpenChange,
  onFilePathClick,
  children,
  ...props
}: IStackTraceProps) {
  const state = useControllableValue(open, defaultOpen, onOpenChange);
  const parsed = React.useMemo(
    () => parseStackTrace(trace) ?? fallbackTrace(trace),
    [trace],
  );
  const contextValue = React.useMemo(
    () => ({
      trace: parsed,
      raw: trace,
      open: state.value,
      setOpen: state.setValue,
      onFilePathClick,
    }),
    [onFilePathClick, parsed, state.setValue, state.value, trace],
  );
  return (
    <StackTraceContext.Provider value={contextValue}>
      <Collapsible
        className={cn("ai-stack-trace", className)}
        open={state.value}
        onOpenChange={state.setValue}
        {...props}
      >
        {children}
      </Collapsible>
    </StackTraceContext.Provider>
  );
}

export type IStackTraceHeaderProps = React.ComponentProps<"div">;

export function StackTraceHeader({
  className,
  children,
  ...props
}: IStackTraceHeaderProps) {
  const { open, setOpen } = useStackTrace();
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setOpen(!open);
  };
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={open}
      className={cn("ai-stack-trace-head", className)}
      onClick={() => setOpen(!open)}
      onKeyDown={onKeyDown}
      {...props}
    >
      {children}
    </div>
  );
}

export function StackTraceError({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("ai-stack-trace-error", className)} {...props}>
      <AlertTriangleIcon className="ai-stack-trace-alert" size={14} />
      {children}
    </div>
  );
}

export function StackTraceErrorType({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  const { trace } = useStackTrace();
  return (
    <span className={cn("ai-stack-trace-error-type", className)} {...props}>
      {children ?? trace.errorType}
    </span>
  );
}

export function StackTraceErrorMessage({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  const { trace } = useStackTrace();
  return (
    <span className={cn("ai-stack-trace-error-message", className)} {...props}>
      {children ?? trace.errorMessage}
    </span>
  );
}

const stopEvent = (event: React.SyntheticEvent) => event.stopPropagation();

export function StackTraceActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      className={cn("ai-stack-trace-actions", className)}
      onClick={stopEvent}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
      {...props}
    />
  );
}

export type IStackTraceCopyButtonProps = React.ComponentProps<typeof Button> & {
  onCopy?: () => void;
  onError?: (error: Error) => void;
  timeout?: number;
};

const copyToClipboard = async (raw: string) => {
  const clipboard = navigator?.clipboard;
  if (!clipboard?.writeText) throw new Error("Clipboard API not available");
  await clipboard.writeText(raw);
};

export function StackTraceCopyButton({
  onCopy,
  onError,
  timeout = 2000,
  className,
  children,
  ...props
}: IStackTraceCopyButtonProps) {
  const { raw } = useStackTrace();
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<
    typeof globalThis.setTimeout
  > | null>(null);
  React.useEffect(
    () => () => {
      if (timerRef.current !== null) globalThis.clearTimeout(timerRef.current);
    },
    [],
  );
  const copy = () => {
    void copyToClipboard(raw)
      .then(() => {
        setCopied(true);
        onCopy?.();
        timerRef.current = globalThis.setTimeout(
          () => setCopied(false),
          timeout,
        );
      })
      .catch((error: unknown) =>
        onError?.(error instanceof Error ? error : new Error("Copy failed")),
      );
  };
  return (
    <Button
      aria-label={copied ? "Copied stack trace" : "Copy stack trace"}
      className={cn("ai-stack-trace-copy", className)}
      onClick={copy}
      size="icon-sm"
      variant="ghost"
      {...props}
    >
      {children ?? (copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />)}
    </Button>
  );
}

export function StackTraceExpandButton({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { open } = useStackTrace();
  return (
    <div className={cn("ai-stack-trace-expand", className)} {...props}>
      <ChevronDownIcon
        className={cn("ai-stack-trace-chevron", open && "is-open")}
        size={16}
        aria-hidden="true"
      />
    </div>
  );
}

export type IStackTraceContentProps = React.ComponentProps<
  typeof CollapsibleContent
> & { maxHeight?: number };

export function StackTraceContent({
  className,
  maxHeight = 400,
  ...props
}: IStackTraceContentProps) {
  return (
    <CollapsibleContent
      className={cn("ai-stack-trace-content", className)}
      style={{ maxHeight }}
      {...props}
    />
  );
}

type IFilePathButtonProps = {
  frame: IStackFrame;
  onFilePathClick?: (filePath: string, line?: number, column?: number) => void;
};

const FilePathButton = ({ frame, onFilePathClick }: IFilePathButtonProps) => {
  const label = `${frame.filePath ?? ""}${
    frame.lineNumber !== null ? `:${frame.lineNumber}` : ""
  }${frame.columnNumber !== null ? `:${frame.columnNumber}` : ""}`;
  if (!onFilePathClick || !frame.filePath) {
    return <span className="ai-stack-trace-path">{label}</span>;
  }
  return (
    <button
      className="ai-stack-trace-path"
      type="button"
      onClick={() =>
        onFilePathClick(
          frame.filePath!,
          frame.lineNumber ?? undefined,
          frame.columnNumber ?? undefined,
        )
      }
    >
      {label}
    </button>
  );
};

export function StackTraceFrames({
  className,
  showInternalFrames = true,
  ...props
}: React.ComponentProps<"div"> & { showInternalFrames?: boolean }) {
  const { trace, onFilePathClick } = useStackTrace();
  const frames = showInternalFrames
    ? trace.frames
    : trace.frames.filter(frame => !frame.isInternal);
  return (
    <div className={cn("ai-stack-trace-frames", className)} {...props}>
      {frames.map((frame, index) => (
        <div
          className="ai-stack-trace-frame"
          data-internal={frame.isInternal ? "true" : undefined}
          key={`${frame.raw}-${index}`}
        >
          <span className="ai-stack-trace-at">at </span>
          {frame.functionName ? (
            <span className="ai-stack-trace-function">
              {frame.functionName}
            </span>
          ) : null}
          {frame.filePath ? (
            <>
              <span className="ai-stack-trace-paren">(</span>
              <FilePathButton frame={frame} onFilePathClick={onFilePathClick} />
              <span className="ai-stack-trace-paren">)</span>
            </>
          ) : null}
          {!frame.filePath && !frame.functionName ? (
            <span>{frame.raw.replace(/^at\s+/, "")}</span>
          ) : null}
        </div>
      ))}
      {frames.length === 0 ? (
        <div className="ai-stack-trace-empty">No stack frames</div>
      ) : null}
    </div>
  );
}
