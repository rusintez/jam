import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Progress } from "@/components/ui/progress";
import { cn } from "cn";
import type { ITokenUsage } from "@uikit/shell-api/contracts";

const PERCENT_MAX = 100;
const ICON_RADIUS = 10;
const ICON_VIEWBOX = 24;
const ICON_CENTER = 12;
const ICON_STROKE_WIDTH = 2;

type IContextSchema = {
  usedTokens: number;
  maxTokens: number;
  usage?: ITokenUsage;
  modelId?: string;
};

const ContextContext = React.createContext<IContextSchema | null>(null);

const useContextValue = () => {
  const context = React.useContext(ContextContext);
  if (!context) {
    throw new Error("Context components must be used within Context");
  }
  return context;
};

export type IContextProps = React.ComponentProps<typeof HoverCard> &
  IContextSchema;

export function Context({
  usedTokens,
  maxTokens,
  usage,
  modelId,
  ...props
}: IContextProps) {
  const contextValue = React.useMemo(
    () => ({ maxTokens, modelId, usage, usedTokens }),
    [maxTokens, modelId, usage, usedTokens],
  );
  return (
    <ContextContext.Provider value={contextValue}>
      <HoverCard {...props} />
    </ContextContext.Provider>
  );
}

function ContextIcon() {
  const { usedTokens, maxTokens } = useContextValue();
  const circumference = 2 * Math.PI * ICON_RADIUS;
  const usedPercent = Math.min(1, Math.max(0, usedTokens / maxTokens));
  const dashOffset = circumference * (1 - usedPercent);
  return (
    <svg
      aria-label="Model context usage"
      height="20"
      role="img"
      style={{ color: "currentcolor" }}
      viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
      width="20"
    >
      <circle
        cx={ICON_CENTER}
        cy={ICON_CENTER}
        fill="none"
        opacity="0.25"
        r={ICON_RADIUS}
        stroke="currentColor"
        strokeWidth={ICON_STROKE_WIDTH}
      />
      <circle
        cx={ICON_CENTER}
        cy={ICON_CENTER}
        fill="none"
        opacity="0.7"
        r={ICON_RADIUS}
        stroke="currentColor"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={dashOffset}
        strokeLinecap="round"
        strokeWidth={ICON_STROKE_WIDTH}
        style={{ transform: "rotate(-90deg)", transformOrigin: "center" }}
      />
    </svg>
  );
}

export function ContextTrigger({
  ...props
}: React.ComponentProps<typeof Button>) {
  const { usedTokens, maxTokens } = useContextValue();
  const usedPercent = usedTokens / maxTokens;
  const renderedPercent = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    style: "percent",
  }).format(usedPercent);
  const button = (
    <Button type="button" variant="ghost" {...props}>
      <span className="font-medium text-muted-foreground">
        {renderedPercent}
      </span>
      <ContextIcon />
    </Button>
  );
  return <HoverCardTrigger render={button} />;
}

export function ContextContent({
  className,
  ...props
}: React.ComponentProps<typeof HoverCardContent>) {
  return (
    <HoverCardContent
      className={cn("min-w-60 divide-y overflow-hidden p-0", className)}
      {...props}
    />
  );
}

export function ContextContentHeader({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { usedTokens, maxTokens } = useContextValue();
  const usedPercent = usedTokens / maxTokens;
  const displayPct = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    style: "percent",
  }).format(Math.min(1, Math.max(0, usedPercent)));
  const used = new Intl.NumberFormat("en-US", {
    notation: "compact",
  }).format(usedTokens);
  const total = new Intl.NumberFormat("en-US", {
    notation: "compact",
  }).format(maxTokens);
  return (
    <div className={cn("w-full space-y-2 p-3", className)} {...props}>
      {children ?? (
        <>
          <div className="flex items-center justify-between gap-3 text-xs">
            <p>{displayPct}</p>
            <p className="font-mono text-muted-foreground">
              {used} / {total}
            </p>
          </div>
          <div className="space-y-2">
            <Progress
              className="bg-muted"
              value={Math.min(100, Math.max(0, usedPercent * PERCENT_MAX))}
            />
          </div>
        </>
      )}
    </div>
  );
}

export function ContextContentBody({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("w-full p-3", className)} {...props}>
      {children}
    </div>
  );
}

const formatCost = (costUsd: number) =>
  new Intl.NumberFormat("en-US", {
    currency: "USD",
    style: "currency",
    minimumFractionDigits: costUsd < 0.01 ? 4 : 2,
    maximumFractionDigits: costUsd < 0.01 ? 6 : 2,
  }).format(costUsd);

export function ContextContentFooter({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { modelId, usage } = useContextValue();
  const costUsd = usage?.costUsd;
  return (
    <div
      className={cn(
        "flex w-full items-center justify-between gap-3 bg-secondary p-3 text-xs",
        className,
      )}
      {...props}
    >
      {children ??
        (costUsd !== undefined && costUsd > 0 ? (
          <>
            <span className="text-muted-foreground">Total cost</span>
            <span>{formatCost(costUsd)}</span>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">Model</span>
            <span>{modelId ?? usage?.modelId ?? "—"}</span>
          </>
        ))}
    </div>
  );
}

const formatTokens = (tokens: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact" }).format(tokens);

function UsageRow({
  label,
  tokens,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  label: string;
  tokens: number;
}) {
  if (children) return children;
  if (!tokens) return null;
  return (
    <div
      className={cn("flex items-center justify-between text-xs", className)}
      {...props}
    >
      <span className="text-muted-foreground">{label}</span>
      <span>{formatTokens(tokens)}</span>
    </div>
  );
}

export function ContextInputUsage(props: React.ComponentProps<"div">) {
  const { usage } = useContextValue();
  return <UsageRow label="Input" tokens={usage?.inputTokens ?? 0} {...props} />;
}

export function ContextOutputUsage(props: React.ComponentProps<"div">) {
  const { usage } = useContextValue();
  return (
    <UsageRow label="Output" tokens={usage?.outputTokens ?? 0} {...props} />
  );
}

export function ContextReasoningUsage(props: React.ComponentProps<"div">) {
  const { usage } = useContextValue();
  return (
    <UsageRow
      label="Reasoning"
      tokens={usage?.reasoningTokens ?? 0}
      {...props}
    />
  );
}

export function ContextCacheUsage(props: React.ComponentProps<"div">) {
  const { usage } = useContextValue();
  const cacheTokens =
    (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0);
  return <UsageRow label="Cache" tokens={cacheTokens} {...props} />;
}
