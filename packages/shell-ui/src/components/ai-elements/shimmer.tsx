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
      className={cn("shimmer", className)}
      style={
        { "--shimmer-duration": `${duration * 1000}ms` } as React.CSSProperties
      }
    >
      {children}
    </Component>
  );
}
