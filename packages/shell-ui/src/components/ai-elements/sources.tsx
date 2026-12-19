import * as React from "react";
import { cn } from "cn";
import { BookIcon, ChevronDownIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

export type ISourcesProps = React.ComponentProps<typeof Collapsible>;

export const Sources = ({ className, ...props }: ISourcesProps) => (
  <Collapsible className={cn("ai-sources", className)} {...props} />
);

export type ISourcesTriggerProps = React.ComponentProps<
  typeof CollapsibleTrigger
> & {
  count: number;
};

export const SourcesTrigger = ({
  className,
  count,
  children,
  ...props
}: ISourcesTriggerProps) => (
  <CollapsibleTrigger
    className={cn("ai-sources-trigger", className)}
    {...props}
  >
    {children ?? (
      <>
        <span>
          Used {count} {count === 1 ? "source" : "sources"}
        </span>
        <ChevronDownIcon className="ai-sources-chevron" size={14} />
      </>
    )}
  </CollapsibleTrigger>
);

export type ISourcesContentProps = React.ComponentProps<
  typeof CollapsibleContent
>;

export const SourcesContent = ({
  className,
  ...props
}: ISourcesContentProps) => (
  <CollapsibleContent
    className={cn("ai-sources-content", className)}
    {...props}
  />
);

export type ISourceProps = React.ComponentProps<"a">;

export const Source = ({ href, title, children, ...props }: ISourceProps) => (
  <a
    className="ai-source"
    href={href}
    rel="noreferrer"
    target="_blank"
    {...props}
  >
    {children ?? (
      <>
        <BookIcon size={14} aria-hidden="true" />
        <span>{title}</span>
      </>
    )}
  </a>
);
