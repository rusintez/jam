import * as React from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { MarkdownBlocks } from "@/shell/thread/markdown-blocks";
import { cn } from "cn";
import { BrainIcon, ChevronDownIcon } from "lucide-react";
import { Shimmer } from "./shimmer";
import { useControllableValue } from "./use-controllable";

type IReasoningContext = {
  isStreaming: boolean;
  isOpen: boolean;
  duration: number | undefined;
};

const ReasoningContext = React.createContext<IReasoningContext | null>(null);

export const useReasoning = () => {
  const context = React.useContext(ReasoningContext);
  if (!context) {
    throw new Error("Reasoning components must be used within Reasoning");
  }
  return context;
};

export type IReasoningProps = Omit<
  React.ComponentProps<typeof Collapsible>,
  "open" | "defaultOpen" | "onOpenChange"
> & {
  isStreaming?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  duration?: number;
};

const useReasoningOpen = ({
  isStreaming,
  open,
  defaultOpen,
  onOpenChange,
}: Pick<
  IReasoningProps,
  "isStreaming" | "open" | "defaultOpen" | "onOpenChange"
>) => {
  const { value: isOpen, setValue: setIsOpen } = useControllableValue(
    open,
    defaultOpen ?? isStreaming ?? false,
    onOpenChange,
  );
  const autoClosed = React.useRef(false);
  const wasStreaming = React.useRef(isStreaming);
  React.useEffect(() => {
    const justStopped = wasStreaming.current && !isStreaming;
    wasStreaming.current = isStreaming;
    if (isStreaming) {
      if (open === undefined && defaultOpen !== false && !isOpen) {
        setIsOpen(true);
      }
      return;
    }
    if (!justStopped || autoClosed.current) return;
    const timer = globalThis.setTimeout(() => {
      autoClosed.current = true;
      if (open === undefined) setIsOpen(false);
    }, 1000);
    return () => globalThis.clearTimeout(timer);
  }, [defaultOpen, isOpen, isStreaming, open, setIsOpen]);
  return { isOpen, setIsOpen };
};

export function Reasoning({
  className,
  isStreaming = false,
  open,
  defaultOpen,
  onOpenChange,
  duration,
  children,
  ...props
}: IReasoningProps) {
  const { isOpen, setIsOpen } = useReasoningOpen({
    isStreaming,
    open,
    defaultOpen,
    onOpenChange,
  });
  const contextValue = React.useMemo(
    () => ({ duration, isOpen, isStreaming }),
    [duration, isOpen, isStreaming],
  );
  return (
    <ReasoningContext.Provider value={contextValue}>
      <Collapsible
        className={cn("not-prose mb-4", className)}
        open={isOpen}
        onOpenChange={setIsOpen}
        {...props}
      >
        {children}
      </Collapsible>
    </ReasoningContext.Provider>
  );
}

export type IReasoningTriggerProps = React.ComponentProps<
  typeof CollapsibleTrigger
> & {
  getThinkingMessage?: (
    isStreaming: boolean,
    duration?: number,
  ) => React.ReactNode;
};

const defaultThinkingMessage = (
  isStreaming: boolean,
  duration: number | undefined,
) => {
  if (isStreaming || duration === 0) {
    return <Shimmer duration={1}>Thinking...</Shimmer>;
  }
  if (duration === undefined) return <p>Thought for a few seconds</p>;
  return <p>Thought for {duration} seconds</p>;
};

export function ReasoningTrigger({
  className,
  children,
  getThinkingMessage = defaultThinkingMessage,
  ...props
}: IReasoningTriggerProps) {
  const { isStreaming, duration } = useReasoning();
  return (
    <CollapsibleTrigger
      className={cn("flex w-full items-center gap-2 text-sm", className)}
      {...props}
    >
      {children ?? (
        <>
          <BrainIcon className="size-4" />
          {getThinkingMessage(isStreaming, duration)}
          <ChevronDownIcon className="ai-reasoning-chevron size-4 transition-transform" />
        </>
      )}
    </CollapsibleTrigger>
  );
}

export type IReasoningContentProps = React.ComponentProps<
  typeof CollapsibleContent
> & {
  children: string;
};

export function ReasoningContent({
  className,
  children,
  ...props
}: IReasoningContentProps) {
  return (
    <CollapsibleContent
      className={cn("ai-reasoning-content mt-4 text-sm", className)}
      {...props}
    >
      <div className="shell-markdown">
        <MarkdownBlocks markdown={children} />
      </div>
    </CollapsibleContent>
  );
}
