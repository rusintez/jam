import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IOnboardingStep } from "@uikit/shell-api/contracts";
import { useOnboarding } from "./OnboardingProvider";

function PrivacyNote({
  principal,
  workspaceName,
}: {
  principal: boolean;
  workspaceName: string;
}) {
  return (
    <div className="shell-onboarding-note">
      <p>
        <strong>Only you can see your profile in {workspaceName}.</strong> Your
        answers shape your own suggestions and, for the principal, your private
        Chief of Staff thread.
      </p>
      <p>
        {principal
          ? "A company style guide is published separately, and you can invite teammates at the end. Nothing is sent from this setup."
          : "Everyone in a shared thread can read the messages you send there. We never add private answers to a shared prompt or thread automatically."}
      </p>
    </div>
  );
}

export function WelcomeStep({
  principal,
  workspaceName,
  next,
  onContinue,
}: {
  principal: boolean;
  workspaceName: string;
  next: IOnboardingStep;
  onContinue: () => void;
}) {
  const { save, closeDialog, busy, loading } = useOnboarding();
  const start = async () => {
    const ok = await save({ step: next, status: "in_progress" });
    if (ok) onContinue();
  };
  return (
    <div className="shell-onboarding-step">
      <h3>
        {principal ? `Set up ${workspaceName}` : `Welcome to ${workspaceName}`}
      </h3>
      <p className="shell-onboarding-lead">
        {principal
          ? "Answer up to 4 quick questions, publish a company guide, and bring your team in. Skip anything you do not want to answer."
          : "Tell Breezy how you like to help in up to 2 questions, check this browser's preferences, and jump into the thread you came for."}
      </p>
      <PrivacyNote principal={principal} workspaceName={workspaceName} />
      <div className="shell-onboarding-actions">
        <Button
          variant="default"
          disabled={busy || loading}
          onClick={() => void start()}
        >
          {principal ? "Get started" : "Personalize"}
        </Button>
        <Button disabled={busy} onClick={() => void closeDialog()}>
          {principal ? "Go to workspace" : "Jump in"}
        </Button>
      </div>
    </div>
  );
}
