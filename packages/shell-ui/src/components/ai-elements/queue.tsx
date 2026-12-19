import * as React from "react";
import { cn } from "cn";
import { ChevronDownIcon, PaperclipIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface IQueueMessagePart {
  type: string;
  text?: string;
  url?: string;
  filename?: string;
  mediaType?: string;
}

export interface IQueueMessage {
  id: string;
  parts: IQueueMessagePart[];
}

export interface IQueueTodo {
  id: string;
  title: string;
  description?: string;
  status?: "pending" | "completed";
}

export type IQueueItemProps = React.ComponentProps<"li">;

export const QueueItem = ({ className, ...props }: IQueueItemProps) => (
  <li className={cn("ai-queue-item group", className)} {...props} />
);

export type IQueueItemIndicatorProps = React.ComponentProps<"span"> & {
  completed?: boolean;
};

export const QueueItemIndicator = ({
  completed = false,
  className,
  ...props
}: IQueueItemIndicatorProps) => (
  <span
    className={cn("ai-queue-indicator", className)}
    data-completed={completed ? "true" : undefined}
    {...props}
  />
);

export type IQueueItemContentProps = React.ComponentProps<"span"> & {
  completed?: boolean;
};

export const QueueItemContent = ({
  completed = false,
  className,
  ...props
}: IQueueItemContentProps) => (
  <span
    className={cn("ai-queue-content", className)}
    data-completed={completed ? "true" : undefined}
    {...props}
  />
);

export type IQueueItemDescriptionProps = React.ComponentProps<"div"> & {
  completed?: boolean;
};

export const QueueItemDescription = ({
  completed = false,
  className,
  ...props
}: IQueueItemDescriptionProps) => (
  <div
    className={cn("ai-queue-description", className)}
    data-completed={completed ? "true" : undefined}
    {...props}
  />
);

export type IQueueItemActionsProps = React.ComponentProps<"div">;

export const QueueItemActions = ({
  className,
  ...props
}: IQueueItemActionsProps) => (
  <div className={cn("ai-queue-actions", className)} {...props} />
);

export type IQueueItemActionProps = Omit<
  React.ComponentProps<typeof Button>,
  "variant" | "size"
>;

export const QueueItemAction = ({
  className,
  ...props
}: IQueueItemActionProps) => (
  <Button
    className={cn("ai-queue-action", className)}
    size="icon"
    type="button"
    variant="ghost"
    {...props}
  />
);

export type IQueueItemAttachmentProps = React.ComponentProps<"div">;

export const QueueItemAttachment = ({
  className,
  ...props
}: IQueueItemAttachmentProps) => (
  <div className={cn("ai-queue-attachment", className)} {...props} />
);

export type IQueueItemImageProps = React.ComponentProps<"img">;

export const QueueItemImage = ({
  className,
  ...props
}: IQueueItemImageProps) => (
  <img alt="" className={cn("ai-queue-image", className)} {...props} />
);

export type IQueueItemFileProps = React.ComponentProps<"span">;

export const QueueItemFile = ({
  children,
  className,
  ...props
}: IQueueItemFileProps) => (
  <span className={cn("ai-queue-file", className)} {...props}>
    <PaperclipIcon size={12} aria-hidden="true" />
    <span>{children}</span>
  </span>
);

export type IQueueListProps = React.ComponentProps<typeof ScrollArea>;

export const QueueList = ({
  children,
  className,
  ...props
}: IQueueListProps) => (
  <ScrollArea className={cn("ai-queue-list", className)} {...props}>
    <div className="ai-queue-list-inner">
      <ul>{children}</ul>
    </div>
  </ScrollArea>
);

export type IQueueSectionProps = React.ComponentProps<typeof Collapsible>;

export const QueueSection = ({
  className,
  defaultOpen = true,
  ...props
}: IQueueSectionProps) => (
  <Collapsible
    className={cn("ai-queue-section", className)}
    defaultOpen={defaultOpen}
    {...props}
  />
);

export type IQueueSectionTriggerProps = React.ComponentProps<
  typeof CollapsibleTrigger
>;

export const QueueSectionTrigger = ({
  children,
  className,
  ...props
}: IQueueSectionTriggerProps) => (
  <CollapsibleTrigger
    className={cn("ai-queue-section-trigger group", className)}
    {...props}
  >
    {children}
  </CollapsibleTrigger>
);

export type IQueueSectionLabelProps = React.ComponentProps<"span"> & {
  count?: number;
  label: string;
  icon?: React.ReactNode;
};

export const QueueSectionLabel = ({
  count,
  label,
  icon,
  className,
  ...props
}: IQueueSectionLabelProps) => (
  <span className={cn("ai-queue-section-label", className)} {...props}>
    <ChevronDownIcon
      className="ai-queue-section-chevron"
      size={16}
      aria-hidden="true"
    />
    {icon}
    <span>
      {count} {label}
    </span>
  </span>
);

export type IQueueSectionContentProps = React.ComponentProps<
  typeof CollapsibleContent
>;

export const QueueSectionContent = ({
  className,
  ...props
}: IQueueSectionContentProps) => (
  <CollapsibleContent
    className={cn("ai-queue-section-content", className)}
    {...props}
  />
);

export type IQueueProps = React.ComponentProps<"div">;

export const Queue = ({ className, ...props }: IQueueProps) => (
  <div className={cn("ai-queue", className)} {...props} />
);
