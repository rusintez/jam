import * as React from "react";
import type { IPlanStep, IThreadPlan } from "@uikit/shell-api/contracts";
import {
  Plan,
  PlanAction,
  PlanContent,
  PlanDescription,
  PlanFooter,
  PlanHeader,
  PlanTitle,
  PlanTrigger,
} from "@/components/ai-elements/plan";
import {
  QueueItemContent,
  QueueItemDescription,
  QueueItemIndicator,
} from "@/components/ai-elements/queue";
import { Task, TaskContent, TaskTrigger } from "@/components/ai-elements/task";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { CheckIcon, ListTodoIcon, XIcon } from "lucide-react";
import {
  planProgress,
  planTriggerTitle,
  readPlanExpanded,
  writePlanExpanded,
} from "../../engine/plan";
import { useApprovalActions } from "../../thread/approval-context";

const usePlanExpanded = (plan: IThreadPlan) => {
  const [expanded, setExpanded] = React.useState(() => {
    try {
      return readPlanExpanded(globalThis.localStorage, plan.threadId, plan.id);
    } catch {
      return false;
    }
  });
  const change = (next: boolean) => {
    setExpanded(next);
    try {
      writePlanExpanded(globalThis.localStorage, plan.threadId, plan.id, next);
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  };
  return [expanded, change] as const;
};

function PlanStepsList({ steps }: { steps: readonly IPlanStep[] }) {
  return (
    <ol className="shell-plan-steps">
      {steps.map((step, index) => (
        <li key={step.id} className="shell-plan-step" data-status={step.status}>
          <span className="shell-plan-step-number">{index + 1}</span>
          <div className="shell-plan-step-copy">
            <strong>{step.title}</strong>
            {step.detail ? <p>{step.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function PlanDecisionButtons({
  disabled,
  onResolve,
}: {
  disabled: boolean;
  onResolve: (decision: "approved" | "denied") => void;
}) {
  return (
    <>
      <Button
        size="sm"
        variant="default"
        aria-label="Approve plan"
        disabled={disabled}
        onClick={() => onResolve("approved")}
      >
        <CheckIcon size={14} aria-hidden="true" />
        Approve &amp; build
      </Button>
      <Button
        size="sm"
        variant="outline"
        aria-label="Deny plan"
        disabled={disabled}
        onClick={() => onResolve("denied")}
      >
        <XIcon size={14} aria-hidden="true" />
        Deny
      </Button>
    </>
  );
}

function ProposedPlanFooter({ plan }: { plan: IThreadPlan }) {
  const actions = useApprovalActions();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const resolve = (decision: "approved" | "denied") => {
    if (!plan.approvalId || !actions.enabled || busy) return;
    setBusy(true);
    setError("");
    void actions
      .resolve(plan.approvalId, decision)
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not resolve plan",
        );
      })
      .finally(() => setBusy(false));
  };
  return (
    <>
      <PlanFooter className="shell-plan-footer">
        {actions.enabled ? (
          <PlanDecisionButtons
            disabled={busy || !plan.approvalId}
            onResolve={resolve}
          />
        ) : (
          <span className="shell-plan-wait">
            <Shimmer>Waiting for principal approval</Shimmer>
          </span>
        )}
      </PlanFooter>
      {error ? (
        <p className="shell-plan-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

function ProposedPlanCard({ plan }: { plan: IThreadPlan }) {
  const [expanded, setExpanded] = usePlanExpanded(plan);
  return (
    <Plan
      className="shell-thread-plan shell-plan-proposed"
      open={expanded}
      onOpenChange={setExpanded}
    >
      <PlanHeader>
        <div className="shell-plan-heading">
          <span className="shell-plan-kicker">
            <ListTodoIcon size={14} aria-hidden="true" />
            Proposed plan
          </span>
          <PlanTitle>Review plan</PlanTitle>
          <PlanDescription>
            {plan.explanation ||
              `${plan.steps.length} steps awaiting principal approval.`}
          </PlanDescription>
        </div>
        <PlanAction>
          <PlanTrigger />
        </PlanAction>
      </PlanHeader>
      <PlanContent>
        <PlanStepsList steps={plan.steps} />
      </PlanContent>
      {expanded ? <ProposedPlanFooter plan={plan} /> : null}
    </Plan>
  );
}

function PlanQueue({ steps }: { steps: readonly IPlanStep[] }) {
  return (
    <ul className="shell-plan-queue">
      {steps.map(step => {
        const completed = step.status === "completed";
        return (
          <li
            key={step.id}
            className="shell-plan-queue-item"
            data-status={step.status}
          >
            <QueueItemIndicator completed={completed} />
            <div className="shell-plan-queue-body">
              <QueueItemContent completed={completed}>
                {step.status === "in_progress" ? (
                  <Shimmer>{step.title}</Shimmer>
                ) : (
                  step.title
                )}
              </QueueItemContent>
              {step.detail ? (
                <QueueItemDescription completed={completed}>
                  {step.status === "in_progress" ? (
                    <Shimmer>{step.detail}</Shimmer>
                  ) : (
                    step.detail
                  )}
                </QueueItemDescription>
              ) : null}
            </div>
            {step.status === "in_progress" ? (
              <Badge className="shell-plan-step-badge" variant="secondary">
                <Shimmer>In progress</Shimmer>
              </Badge>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ActivePlanTask({ plan }: { plan: IThreadPlan }) {
  const progress = planProgress(plan);
  const [expanded, setExpanded] = usePlanExpanded(plan);
  return (
    <Task
      className="shell-thread-plan shell-plan-active"
      data-status={plan.status}
      open={expanded}
      onOpenChange={setExpanded}
      defaultOpen={false}
    >
      <TaskTrigger
        className="shell-plan-task-trigger"
        title={planTriggerTitle(plan)}
      />
      <TaskContent className="shell-plan-task-content">
        <div className="shell-plan-task-meta">
          {plan.explanation ? <p>{plan.explanation}</p> : null}
          <Badge
            variant={plan.status === "rejected" ? "destructive" : "secondary"}
          >
            {progress.completed}/{progress.total} completed
          </Badge>
        </div>
        <PlanQueue steps={plan.steps} />
      </TaskContent>
    </Task>
  );
}

export function ThreadPlanCard({ plan }: { plan?: IThreadPlan | null }) {
  if (!plan) return null;
  return plan.status === "proposed" ? (
    <ProposedPlanCard key={plan.id} plan={plan} />
  ) : (
    <ActivePlanTask key={plan.id} plan={plan} />
  );
}
