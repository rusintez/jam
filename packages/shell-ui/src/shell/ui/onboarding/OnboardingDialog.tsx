import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { IOnboarding, IOnboardingStep } from "@uikit/shell-api/contracts";
import {
  nextStep,
  resumeStep,
  stepAllowed,
  stepPosition,
} from "../../engine/onboarding";
import {
  useOnboarding,
  type IOnboardingContextValue,
} from "./OnboardingProvider";
import { WelcomeStep } from "./WelcomeStep";
import { InterviewStep } from "./InterviewStep";
import { StyleGuideStep } from "./StyleGuideStep";
import { PreferencesStep } from "./PreferencesStep";
import { InviteStep } from "./InviteStep";
import { FinishStep } from "./FinishStep";

function DialogHeader({
  principal,
  workspaceName,
  step,
}: {
  principal: boolean;
  workspaceName: string;
  step: IOnboardingStep;
}) {
  const position = stepPosition(principal, step);
  return (
    <header className="shell-dialog-head">
      <div>
        <p className="shell-eyebrow">
          {workspaceName} · {principal ? "Principal setup" : "Member setup"}
        </p>
        <DialogTitle>Make Breezy yours</DialogTitle>
        <DialogDescription>
          Step {position.index + 1} of {position.total}. Only you can see your
          profile; skip anything and finish later.
        </DialogDescription>
      </div>
    </header>
  );
}

function DialogFooter({
  step,
  context,
}: {
  step: IOnboardingStep;
  context: IOnboardingContextValue;
}) {
  const { busy, error, closeDialog, reload } = context;
  return (
    <footer className="shell-onboarding-footer">
      {busy ? <p role="status">Saving…</p> : null}
      {error ? (
        <div className="shell-onboarding-error">
          <p role="alert" className="shell-form-error">
            {error}
          </p>
          <Button disabled={busy} onClick={() => void reload()}>
            Reload
          </Button>
        </div>
      ) : null}
      {step !== "welcome" ? (
        <Button disabled={busy} onClick={() => void closeDialog()}>
          Finish later
        </Button>
      ) : null}
      {context.record?.status === "in_progress" ? (
        <Button
          variant="ghost"
          disabled={busy}
          title="Clear unconfirmed drafts and stop setup prompts"
          onClick={() => void context.dismiss()}
        >
          Dismiss
        </Button>
      ) : null}
    </footer>
  );
}

type IDialogBodyProps = {
  record: IOnboarding;
  step: IOnboardingStep;
  next: IOnboardingStep;
  principal: boolean;
  workspaceId: string;
  workspaceName: string;
  state: IOnboardingContextValue["state"];
  chosenThreadId: string | null;
  onChooseThread: (id: string | null) => void;
  setStep: (step: IOnboardingStep) => void;
};

const STEP_VIEWS: Record<
  IOnboardingStep,
  (props: IDialogBodyProps) => React.ReactNode
> = {
  welcome: props => (
    <WelcomeStep
      principal={props.principal}
      workspaceName={props.workspaceName}
      next={props.next}
      onContinue={() => props.setStep(props.next)}
    />
  ),
  interview: props => (
    <InterviewStep
      record={props.record}
      principal={props.principal}
      next={props.next}
      onContinue={() => props.setStep(props.next)}
    />
  ),
  style: props => (
    <StyleGuideStep
      record={props.record}
      workspaceId={props.workspaceId}
      workspaceName={props.workspaceName}
      next={props.next}
      onContinue={() => props.setStep(props.next)}
    />
  ),
  preferences: props =>
    props.state.home ? (
      <PreferencesStep
        principal={props.principal}
        workspace={props.state.home.workspace}
        next={props.next}
        onContinue={() => props.setStep(props.next)}
      />
    ) : null,
  invite: props =>
    props.state.home ? (
      <InviteStep
        workspaceId={props.workspaceId}
        projects={props.state.home.projects}
        activeThreadId={props.state.activeThreadId}
        next={props.next}
        onContinue={() => props.setStep(props.next)}
        onChooseThread={props.onChooseThread}
      />
    ) : null,
  finish: props => (
    <FinishStep
      record={props.record}
      principal={props.principal}
      workspaceName={props.workspaceName}
      chosenThreadId={props.chosenThreadId}
    />
  ),
};

function DialogBody(props: IDialogBodyProps) {
  return <>{STEP_VIEWS[props.step](props)}</>;
}

export function OnboardingDialog() {
  const context = useOnboarding();
  const workspace = context.state.home?.workspace;
  if (!context.open || !context.record || !workspace) return null;
  return (
    <OnboardingDialogOpen
      context={context}
      workspaceId={workspace.id}
      workspaceName={workspace.name}
    />
  );
}

const useDialogState = (
  context: IOnboardingContextValue,
  principal: boolean,
) => {
  const { record, initialStep } = context;
  const [chosenThreadId, setChosenThreadId] = React.useState<string | null>(
    null,
  );
  const [step, setStep] = React.useState<IOnboardingStep>(() => {
    if (!record) return "welcome";
    const allowed = initialStep && stepAllowed(principal, initialStep);
    return allowed ? initialStep : resumeStep(record, principal);
  });
  return {
    chosenThreadId,
    setChosenThreadId,
    step,
    setStep,
    next: nextStep(principal, step),
  };
};

function OnboardingDialogOpen({
  context,
  workspaceId,
  workspaceName,
}: {
  context: IOnboardingContextValue;
  workspaceId: string;
  workspaceName: string;
}) {
  const { state, record, busy, closeDialog } = context;
  const principal = Boolean(
    state.me?.isPrincipal && state.home?.role === "principal",
  );
  const dialogState = useDialogState(context, principal);
  return (
    <Dialog
      open
      onOpenChange={nextOpen => {
        if (!nextOpen && !busy) void closeDialog();
      }}
    >
      <DialogContent className="shell-dialog shell-onboarding-dialog">
        <DialogHeader
          principal={principal}
          workspaceName={workspaceName}
          step={dialogState.step}
        />
        {record ? (
          <DialogBody
            key={context.conflictToken}
            record={record}
            step={dialogState.step}
            next={dialogState.next}
            principal={principal}
            workspaceId={workspaceId}
            workspaceName={workspaceName}
            state={state}
            chosenThreadId={dialogState.chosenThreadId}
            onChooseThread={dialogState.setChosenThreadId}
            setStep={dialogState.setStep}
          />
        ) : (
          <p role="status">Loading setup…</p>
        )}
        <DialogFooter step={dialogState.step} context={context} />
      </DialogContent>
    </Dialog>
  );
}
