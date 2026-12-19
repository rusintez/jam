import * as React from "react";
import { Button } from "@/components/ui/button";
import { SparklesIcon } from "lucide-react";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import {
  memberSuggestion,
  shouldShowThreadWelcome,
} from "../../engine/onboarding";
import { useOnboarding } from "./OnboardingProvider";

function WelcomeCopy({ title }: { title: string }) {
  return (
    <div className="shell-thread-welcome-copy">
      <SparklesIcon size={16} aria-hidden="true" />
      <div>
        <strong>Welcome to {title}</strong>
        <p>
          Everyone in this thread can read its messages. You can post replies
          and follow the conversation. Personalize Breezy for private
          suggestions, or jump straight in.
        </p>
      </div>
    </div>
  );
}

export function ThreadWelcome({ thread }: { thread: IThreadSummary }) {
  const { record, state, api, dismiss, openOnboarding, busy } = useOnboarding();
  const principal = Boolean(
    state.me?.isPrincipal && state.home?.role === "principal",
  );
  if (!shouldShowThreadWelcome(record, principal, thread)) return null;
  const suggestion = memberSuggestion(record?.profile ?? {}, thread.title);
  const useDraft = () => {
    if (!state.composer.trim()) api.setComposer(suggestion);
    void dismiss();
  };
  return (
    <section className="shell-thread-welcome" aria-label="Welcome">
      <WelcomeCopy title={thread.title} />
      <div className="shell-onboarding-actions">
        <Button
          variant="default"
          disabled={busy}
          onClick={() => openOnboarding("interview")}
        >
          Personalize
        </Button>
        {thread.readOnly ? (
          <Button disabled={busy} onClick={() => void dismiss()}>
            Read thread
          </Button>
        ) : (
          <>
            <Button disabled={busy} onClick={useDraft}>
              Use draft
            </Button>
            <Button disabled={busy} onClick={() => void dismiss()}>
              Jump in
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
