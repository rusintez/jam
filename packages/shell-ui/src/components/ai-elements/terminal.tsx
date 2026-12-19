import * as React from "react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/shell/engine/clipboard";
import { cn } from "cn";
import { CheckIcon, CopyIcon, TerminalIcon, Trash2Icon } from "lucide-react";

type ITerminalContext = {
  output: string;
  isStreaming: boolean;
  autoScroll: boolean;
  onClear?: () => void;
};

const TerminalContext = React.createContext<ITerminalContext>({
  autoScroll: true,
  isStreaming: false,
  output: "",
});

export function TerminalHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center justify-between border-zinc-800 border-b px-3 py-2",
        className,
      )}
      {...props}
    />
  );
}

export function TerminalTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "ai-terminal-title flex items-center gap-2 text-zinc-400",
        className,
      )}
      {...props}
    >
      <TerminalIcon className="size-4" />
      {children ?? "Terminal"}
    </div>
  );
}

export function TerminalStatus({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { isStreaming } = React.useContext(TerminalContext);
  if (!isStreaming) return null;
  return (
    <div
      className={cn("flex items-center gap-2 text-xs text-zinc-400", className)}
      {...props}
    />
  );
}

export function TerminalActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center gap-1", className)} {...props} />
  );
}

export function TerminalCopyButton({
  onCopy,
  onError,
  timeout = 2000,
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button> & {
  onCopy?: () => void;
  onError?: (error: Error) => void;
  timeout?: number;
}) {
  const [isCopied, setIsCopied] = React.useState(false);
  const timeoutRef = React.useRef<number>(0);
  const { output } = React.useContext(TerminalContext);
  React.useEffect(
    () => () => {
      window.clearTimeout(timeoutRef.current);
    },
    [],
  );
  const copy = async () => {
    const copied = await copyText(output);
    if (!copied) {
      onError?.(new Error("Clipboard API not available"));
      return;
    }
    setIsCopied(true);
    onCopy?.();
    timeoutRef.current = window.setTimeout(() => setIsCopied(false), timeout);
  };
  const Icon = isCopied ? CheckIcon : CopyIcon;
  return (
    <Button
      className={cn(
        "size-7 shrink-0 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
        className,
      )}
      onClick={() => void copy()}
      size="icon"
      variant="ghost"
      {...props}
    >
      {children ?? <Icon size={14} />}
    </Button>
  );
}

export function TerminalClearButton({
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { onClear } = React.useContext(TerminalContext);
  if (!onClear) return null;
  return (
    <Button
      className={cn(
        "size-7 shrink-0 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
        className,
      )}
      onClick={onClear}
      size="icon"
      variant="ghost"
      {...props}
    >
      {children ?? <Trash2Icon size={14} />}
    </Button>
  );
}

const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

export function TerminalContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { output, isStreaming, autoScroll } = React.useContext(TerminalContext);
  const containerRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || !autoScroll || !output) return;
    container.scrollTop = container.scrollHeight;
  }, [autoScroll, output]);
  return (
    <div
      className={cn(
        "ai-terminal-content max-h-96 overflow-auto p-3 font-mono",
        className,
      )}
      ref={containerRef}
      {...props}
    >
      {children ?? (
        <pre className="whitespace-pre-wrap break-words">
          {output.replace(ANSI_ESCAPE, "")}
          {isStreaming ? (
            <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-zinc-100" />
          ) : null}
        </pre>
      )}
    </div>
  );
}

export function Terminal({
  output,
  isStreaming = false,
  autoScroll = true,
  onClear,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  output: string;
  isStreaming?: boolean;
  autoScroll?: boolean;
  onClear?: () => void;
}) {
  const contextValue = React.useMemo(
    () => ({ autoScroll, isStreaming, onClear, output }),
    [autoScroll, isStreaming, onClear, output],
  );
  return (
    <TerminalContext.Provider value={contextValue}>
      <div
        className={cn(
          "ai-terminal flex flex-col overflow-hidden rounded-lg border bg-zinc-950 text-zinc-100",
          className,
        )}
        {...props}
      >
        {children ?? (
          <>
            <TerminalHeader>
              <TerminalTitle />
              <div className="flex items-center gap-1">
                <TerminalStatus />
                <TerminalActions>
                  <TerminalCopyButton />
                  {onClear ? <TerminalClearButton /> : null}
                </TerminalActions>
              </div>
            </TerminalHeader>
            <TerminalContent />
          </>
        )}
      </div>
    </TerminalContext.Provider>
  );
}
