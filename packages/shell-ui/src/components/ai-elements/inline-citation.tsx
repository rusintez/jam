import * as React from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { sourceHostname } from "@/shell/engine/sources";

export type IInlineCitationProps = React.ComponentProps<"span">;

export const InlineCitation = ({
  className,
  ...props
}: IInlineCitationProps) => (
  <span className={cn("ai-inline-citation", className)} {...props} />
);

export type IInlineCitationTextProps = React.ComponentProps<"span">;

export const InlineCitationText = ({
  className,
  ...props
}: IInlineCitationTextProps) => (
  <span className={cn("ai-inline-citation-text", className)} {...props} />
);

export type IInlineCitationCardProps = React.ComponentProps<typeof HoverCard>;

export const InlineCitationCard = (props: IInlineCitationCardProps) => (
  <HoverCard {...props} />
);

export type IInlineCitationCardTriggerProps = React.ComponentProps<
  typeof Badge
> & {
  sources: string[];
};

export const InlineCitationCardTrigger = ({
  sources,
  className,
  ...props
}: IInlineCitationCardTriggerProps) => {
  const first = sources[0];
  const label = first
    ? `${sourceHostname(first)}${sources.length > 1 ? ` +${sources.length - 1}` : ""}`
    : "source";
  return (
    <HoverCardTrigger
      render={
        <Badge
          className={cn("ai-inline-citation-badge", className)}
          variant="secondary"
          {...props}
        >
          {label}
        </Badge>
      }
    />
  );
};

export type IInlineCitationCardBodyProps = React.ComponentProps<
  typeof HoverCardContent
>;

export const InlineCitationCardBody = ({
  className,
  ...props
}: IInlineCitationCardBodyProps) => (
  <HoverCardContent
    className={cn("ai-inline-citation-body", className)}
    {...props}
  />
);

export type IInlineCitationSourceProps = React.ComponentProps<"div"> & {
  title?: string;
  url?: string;
  description?: string;
};

export const InlineCitationSource = ({
  title,
  url,
  description,
  className,
  children,
  ...props
}: IInlineCitationSourceProps) => (
  <div className={cn("ai-inline-citation-source", className)} {...props}>
    {title ? <h4>{title}</h4> : null}
    {description ? <p>{description}</p> : null}
    {url ? <span className="ai-inline-citation-source-url">{url}</span> : null}
    {children}
  </div>
);

export type IInlineCitationQuoteProps = React.ComponentProps<"blockquote">;

export const InlineCitationQuote = ({
  className,
  ...props
}: IInlineCitationQuoteProps) => (
  <blockquote
    className={cn("ai-inline-citation-quote", className)}
    {...props}
  />
);
