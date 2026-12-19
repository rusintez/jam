import * as React from "react";
import { cn } from "cn";
import { ChevronDownIcon, ListTodoIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

export type ITaskItemFileProps = React.ComponentProps<"div">;

export const TaskItemFile = ({
  children,
  className,
  ...props
}: ITaskItemFileProps) => (
  <div className={cn("ai-task-file", className)} {...props}>
    {children}
  </div>
);

export type ITaskItemProps = React.ComponentProps<"div">;

export const TaskItem = ({ children, className, ...props }: ITaskItemProps) => (
  <div className={cn("ai-task-item", className)} {...props}>
    {children}
  </div>
);

export type ITaskProps = React.ComponentProps<typeof Collapsible>;

export const Task = ({
  defaultOpen = true,
  className,
  ...props
}: ITaskProps) => (
  <Collapsible
    className={cn("ai-task", className)}
    defaultOpen={defaultOpen}
    {...props}
  />
);

export type ITaskTriggerProps = React.ComponentProps<
  typeof CollapsibleTrigger
> & {
  title: string;
};

export const TaskTrigger = ({
  children,
  className,
  title,
  ...props
}: ITaskTriggerProps) => (
  <CollapsibleTrigger
    className={cn("ai-task-trigger group", className)}
    {...props}
  >
    {children ?? (
      <>
        <ListTodoIcon className="ai-task-icon" size={16} aria-hidden="true" />
        <p>{title}</p>
        <ChevronDownIcon
          className="ai-task-chevron"
          size={16}
          aria-hidden="true"
        />
      </>
    )}
  </CollapsibleTrigger>
);

export type ITaskContentProps = React.ComponentProps<typeof CollapsibleContent>;

export const TaskContent = ({
  children,
  className,
  ...props
}: ITaskContentProps) => (
  <CollapsibleContent className={cn("ai-task-content", className)} {...props}>
    <div className="ai-task-content-inner">{children}</div>
  </CollapsibleContent>
);
