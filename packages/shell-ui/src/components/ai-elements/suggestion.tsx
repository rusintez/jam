import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export type ISuggestionsProps = React.ComponentProps<"div">;

export function Suggestions({
  className,
  children,
  ...props
}: ISuggestionsProps) {
  return (
    <div className="ai-suggestions" {...props}>
      <div
        className={cn("flex w-max flex-nowrap items-center gap-2", className)}
      >
        {children}
      </div>
    </div>
  );
}

export type ISuggestionProps = Omit<
  React.ComponentProps<typeof Button>,
  "onClick"
> & {
  suggestion: string;
  onClick?: (suggestion: string) => void;
};

export function Suggestion({
  suggestion,
  onClick,
  className,
  variant = "outline",
  size = "sm",
  children,
  ...props
}: ISuggestionProps) {
  return (
    <Button
      className={cn("cursor-pointer rounded-full px-4", className)}
      onClick={() => onClick?.(suggestion)}
      size={size}
      type="button"
      variant={variant}
      {...props}
    >
      {children || suggestion}
    </Button>
  );
}
