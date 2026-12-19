import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IOnboarding, IProfile } from "@uikit/shell-api/contracts";
import {
  cosDraft,
  memberSuggestion,
  shareableThreads,
} from "../../engine/onboarding";
import { useOnboarding } from "./OnboardingProvider";

const useFinishAction = () => {
  const { save, closeDialog, busy } = useOnboarding();
  const finish = React.useCallback(
    async (after?: () => void) => {
      if (busy) return;
      const ok = await save({
        step: "finish",
        status: "completed",
        draft: {},
      });
      if (!ok) return;
      await closeDialog();
      after?.();
    },
    [busy, closeDialog, save],
  );
  return { finish, busy };
};

function PrincipalFinish({
  workspaceName,
  profile,
  chosenThreadId,
}: {
  workspaceName: string;
  profile: IProfile;
  chosenThreadId: string | null;
}) {
  const { api, state } = useOnboarding();
  const { finish, busy } = useFinishAction();
  const startCos = () =>
    void finish(() => {
      const cosThreadId = state.home?.cosThreadId ?? null;
      const draft =
        cosDraft(profile) || `Help me get started in ${workspaceName}.`;
      if (cosThreadId) api.openThreadPrefilled(cosThreadId, draft, "cos");
      else api.selectNav("cos");
    });
  const openShared = () =>
    void finish(() => {
      const threadId =
        chosenThreadId ?? shareableThreads(state.home?.threads ?? [])[0]?.id;
      if (threadId) api.openThread(threadId);
    });
  const hasThread = Boolean(
    chosenThreadId || shareableThreads(state.home?.threads ?? []).length,
  );
  return (
    <div className="shell-onboarding-actions">
      <Button variant="default" disabled={busy} onClick={startCos}>
        Start with CoS
      </Button>
      {hasThread ? (
        <Button disabled={busy} onClick={openShared}>
          Open shared thread
        </Button>
      ) : null}
      <Button variant="ghost" disabled={busy} onClick={() => void finish()}>
        Finish
      </Button>
    </div>
  );
}

function MemberSuggestionBox({ suggestion }: { suggestion: string }) {
  return (
    <div className="shell-onboarding-preview">
      <strong>Suggested first message</strong>
      <p>{suggestion}</p>
      <span className="shell-field-hint">
        Visible to everyone in this thread when sent. Nothing is sent
        automatically, and an existing draft is kept.
      </span>
    </div>
  );
}

function MemberDraftFinish({
  profile,
  thread,
}: {
  profile: IProfile;
  thread: { title: string } | null;
}) {
  const { api, state } = useOnboarding();
  const { finish, busy } = useFinishAction();
  const suggestion = memberSuggestion(profile, thread ? thread.title : "");
  const useDraft = () =>
    void finish(() => {
      if (!state.composer.trim()) api.setComposer(suggestion);
    });
  return (
    <>
      {thread ? <MemberSuggestionBox suggestion={suggestion} /> : null}
      <div className="shell-onboarding-actions">
        {thread ? (
          <Button variant="default" disabled={busy} onClick={useDraft}>
            Use draft
          </Button>
        ) : null}
        <Button disabled={busy} onClick={() => void finish()}>
          Finish
        </Button>
      </div>
    </>
  );
}

function MemberFinish({ profile }: { profile: IProfile }) {
  const { state } = useOnboarding();
  const { finish, busy } = useFinishAction();
  const thread = state.snapshot?.thread ?? null;
  if (thread?.readOnly) {
    return (
      <div className="shell-onboarding-actions">
        <Button variant="default" disabled={busy} onClick={() => void finish()}>
          Read thread
        </Button>
      </div>
    );
  }
  return <MemberDraftFinish profile={profile} thread={thread} />;
}

export function FinishStep({
  record,
  principal,
  workspaceName,
  chosenThreadId,
}: {
  record: IOnboarding;
  principal: boolean;
  workspaceName: string;
  chosenThreadId: string | null;
}) {
  return (
    <div className="shell-onboarding-step">
      <h3>{principal ? "You're ready" : "You're in"}</h3>
      <p className="shell-onboarding-lead">
        {principal
          ? "Your private profile and shared company guidance are separate. Start a private CoS conversation or open a shared thread — private answers are not copied."
          : "Your profile is private. You can contribute in the thread you joined or personalize later from the sidebar."}
      </p>
      {principal ? (
        <PrincipalFinish
          workspaceName={workspaceName}
          profile={record.profile}
          chosenThreadId={chosenThreadId}
        />
      ) : (
        <MemberFinish profile={record.profile} />
      )}
    </div>
  );
}
