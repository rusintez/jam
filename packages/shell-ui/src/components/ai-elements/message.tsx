import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MarkdownBlocks } from "@/shell/thread/markdown-blocks";
import { cn } from "cn";

export type IMessageRole = "user" | "assistant" | "system";

export type IMessageProps = React.HTMLAttributes<HTMLDivElement> & {
  from: IMessageRole;
};

export function Message({ className, from, ...props }: IMessageProps) {
  return (
    <div
      className={cn(
        "ai-message group flex w-full max-w-[95%] flex-col gap-2",
        from === "user"
          ? "is-user ml-auto justify-end"
          : from === "assistant"
            ? "is-assistant"
            : "is-system",
        className,
      )}
      data-from={from}
      {...props}
    />
  );
}

export type IMessageContentProps = React.HTMLAttributes<HTMLDivElement>;

export function MessageContent({
  children,
  className,
  ...props
}: IMessageContentProps) {
  return (
    <div
      className={cn(
        "ai-message-content is-user:dark flex w-fit min-w-0 max-w-full flex-col gap-2 overflow-hidden text-sm",
        "group-[.is-user]:ml-auto group-[.is-user]:rounded-lg group-[.is-user]:bg-secondary group-[.is-user]:px-4 group-[.is-user]:py-3 group-[.is-user]:text-foreground",
        "group-[.is-assistant]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function MessageActions({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex items-center gap-1", className)} {...props}>
      {children}
    </div>
  );
}

export type IMessageActionProps = React.ComponentProps<typeof Button> & {
  tooltip?: string;
  label?: string;
};

export function MessageAction({
  tooltip,
  children,
  label,
  variant = "ghost",
  size = "icon-sm",
  ...props
}: IMessageActionProps) {
  const button = (
    <Button size={size} type="button" variant={variant} {...props}>
      {children}
      <span className="sr-only">{label || tooltip}</span>
    </Button>
  );
  if (!tooltip) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>
        <p>{tooltip}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export function MessageResponse({
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { children: string }) {
  return (
    <div className={cn("ai-message-response", className)} {...props}>
      <MarkdownBlocks markdown={children} />
    </div>
  );
}

export function MessageToolbar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "mt-4 flex w-full items-center justify-between gap-4",
        className,
      )}
      {...props}
    />
  );
}
