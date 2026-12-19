import * as React from "react";
import { cn } from "cn";
import { ChevronsUpDownIcon } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Shimmer } from "./shimmer";

type IPlanContextValue = {
  isStreaming: boolean;
};

const PlanContext = React.createContext<IPlanContextValue | null>(null);

const usePlan = () => {
  const context = React.useContext(PlanContext);
  if (!context) {
    throw new Error("Plan components must be used within Plan");
  }
  return context;
};

export type IPlanProps = React.ComponentProps<typeof Collapsible> & {
  isStreaming?: boolean;
};

export const Plan = ({
  className,
  isStreaming = false,
  children,
  ...props
}: IPlanProps) => {
  const contextValue = React.useMemo(() => ({ isStreaming }), [isStreaming]);
  return (
    <PlanContext.Provider value={contextValue}>
      <Collapsible data-slot="plan" {...props}>
        <Card className={cn("ai-plan-card", className)}>{children}</Card>
      </Collapsible>
    </PlanContext.Provider>
  );
};

export type IPlanHeaderProps = React.ComponentProps<typeof CardHeader>;

export const PlanHeader = ({ className, ...props }: IPlanHeaderProps) => (
  <CardHeader
    className={cn("ai-plan-header", className)}
    data-slot="plan-header"
    {...props}
  />
);

export type IPlanTitleProps = Omit<
  React.ComponentProps<typeof CardTitle>,
  "children"
> & {
  children: string;
};

export const PlanTitle = ({ children, ...props }: IPlanTitleProps) => {
  const { isStreaming } = usePlan();
  return (
    <CardTitle data-slot="plan-title" {...props}>
      {isStreaming ? <Shimmer>{children}</Shimmer> : children}
    </CardTitle>
  );
};

export type IPlanDescriptionProps = Omit<
  React.ComponentProps<typeof CardDescription>,
  "children"
> & {
  children: string;
};

export const PlanDescription = ({
  className,
  children,
  ...props
}: IPlanDescriptionProps) => {
  const { isStreaming } = usePlan();
  return (
    <CardDescription
      className={cn("ai-plan-description", className)}
      data-slot="plan-description"
      {...props}
    >
      {isStreaming ? <Shimmer>{children}</Shimmer> : children}
    </CardDescription>
  );
};

export type IPlanActionProps = React.ComponentProps<typeof CardAction>;

export const PlanAction = (props: IPlanActionProps) => (
  <CardAction data-slot="plan-action" {...props} />
);

export type IPlanContentProps = React.ComponentProps<typeof CardContent>;

export const PlanContent = ({ className, ...props }: IPlanContentProps) => (
  <CollapsibleContent>
    <CardContent
      data-slot="plan-content"
      className={cn("ai-plan-content", className)}
      {...props}
    />
  </CollapsibleContent>
);

export type IPlanFooterProps = React.ComponentProps<"div">;

export const PlanFooter = ({ className, ...props }: IPlanFooterProps) => (
  <CardFooter
    data-slot="plan-footer"
    className={cn("ai-plan-footer", className)}
    {...props}
  />
);

export type IPlanTriggerProps = React.ComponentProps<typeof CollapsibleTrigger>;

export const PlanTrigger = ({ className, ...props }: IPlanTriggerProps) => (
  <CollapsibleTrigger
    className={cn("ai-plan-trigger", className)}
    data-slot="plan-trigger"
    {...props}
  >
    <ChevronsUpDownIcon size={16} aria-hidden="true" />
    <span className="sr-only">Toggle plan</span>
  </CollapsibleTrigger>
);
