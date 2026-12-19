import * as React from "react";
import { cn } from "cn";

export type IShimmerProps = {
  children: string;
  as?: React.ElementType;
  className?: string;
  duration?: number;
};

export function Shimmer({
  children,
  as: Component = "span",
  className,
  duration = 2,
}: IShimmerProps) {
  return (
    <Component
      className={cn("ai-shimmer", className)}
      style={{ "--ai-shimmer-duration": `${duration}s` } as React.CSSProperties}
    >
      {children}
    </Component>
  );
}
