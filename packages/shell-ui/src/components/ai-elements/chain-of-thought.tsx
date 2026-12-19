import * as React from "react";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { BrainIcon, ChevronDownIcon, DotIcon } from "lucide-react";
import { useControllableValue } from "./use-controllable";

export type IChainOfThoughtProps = React.ComponentProps<"div"> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function ChainOfThought({
  className,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: IChainOfThoughtProps) {
  const { value: isOpen, setValue: setIsOpen } = useControllableValue(
    open,
    defaultOpen,
    onOpenChange,
  );
  return (
    <Collapsible
      className={cn("not-prose w-full space-y-4", className)}
      open={isOpen}
      onOpenChange={setIsOpen}
      {...props}
    >
      {children}
    </Collapsible>
  );
}

export function ChainOfThoughtHeader({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CollapsibleTrigger>) {
  return (
    <CollapsibleTrigger
      className={cn(
        "flex w-full items-center gap-2 text-muted-foreground text-sm transition-colors hover:text-foreground",
        className,
      )}
      {...props}
    >
      <BrainIcon className="size-4 shrink-0" />
      <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
        {children ?? "Chain of Thought"}
      </span>
      <ChevronDownIcon className="ai-chain-chevron size-4 shrink-0 transition-transform" />
    </CollapsibleTrigger>
  );
}

const stepStatusStyles = {
  active: "text-foreground",
  complete: "text-muted-foreground",
  pending: "text-muted-foreground/50",
};

export type IChainOfThoughtStepProps = React.ComponentProps<"div"> & {
  icon?: LucideIcon;
  label: React.ReactNode;
  description?: React.ReactNode;
  status?: "complete" | "active" | "pending";
};

export function ChainOfThoughtStep({
  className,
  icon: Icon = DotIcon,
  label,
  description,
  status = "complete",
  children,
  ...props
}: IChainOfThoughtStepProps) {
  return (
    <div
      className={cn(
        "flex gap-2 text-sm",
        stepStatusStyles[status],
        "animate-in fade-in-0 slide-in-from-top-2",
        className,
      )}
      {...props}
    >
      <div className="relative mt-0.5">
        <Icon className="size-4" />
        <div className="absolute top-7 bottom-0 left-1/2 -mx-px w-px bg-border" />
      </div>
      <div className="flex-1 space-y-2 overflow-hidden">
        <div>{label}</div>
        {description ? (
          <div className="text-muted-foreground text-xs">{description}</div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function ChainOfThoughtSearchResults({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  );
}

export function ChainOfThoughtSearchResult({
  className,
  children,
  ...props
}: React.ComponentProps<typeof Badge>) {
  return (
    <Badge
      className={cn("gap-1 px-2 py-0.5 font-normal text-xs", className)}
      variant="secondary"
      {...props}
    >
      {children}
    </Badge>
  );
}

export function ChainOfThoughtContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CollapsibleContent>) {
  return (
    <CollapsibleContent
      className={cn("mt-2 space-y-3 text-popover-foreground", className)}
      {...props}
    >
      {children}
    </CollapsibleContent>
  );
}

export function ChainOfThoughtImage({
  className,
  children,
  caption,
  ...props
}: React.ComponentProps<"div"> & { caption?: string }) {
  return (
    <div className={cn("mt-2 space-y-2", className)} {...props}>
      <div className="relative flex max-h-[22rem] items-center justify-center overflow-hidden rounded-lg bg-muted p-3">
        {children}
      </div>
      {caption ? (
        <p className="text-muted-foreground text-xs">{caption}</p>
      ) : null}
    </div>
  );
}
