import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { Button } from "@/components/ui/button";
import { XIcon } from "lucide-react";
import { shell } from "../../shell";
import { capabilitiesForThread } from "../../engine/permissions";
import { teammateCatchUpDraft, teammateReplyDraft } from "../../engine/setup";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const storageKey = (userId: string, threadId: string) =>
  `shell-thread-welcome:${userId}:${threadId}`;

const readDismissed = (key: string) => {
  try {
    return globalThis.localStorage?.getItem(key) === "1";
  } catch {
    return false;
  }
};

const writeDismissed = (key: string) => {
  try {
    globalThis.localStorage?.setItem(key, "1");
  } catch {
    // Ignore unavailable storage.
  }
};

function WelcomeCopy({ thread }: { thread: IThreadSummary }) {
  const names = thread.collaborators.map(item => item.name).filter(Boolean);
  const visibility =
    names.length > 0
      ? `Visible to ${names.join(", ")}.`
      : "Everyone in this thread can see it.";
  const helper = thread.readOnly
    ? "This thread is read-only."
    : "Catch up or draft a reply when you’re ready.";
  return (
    <div className="shell-thread-welcome-copy">
      <strong>You’re in “{thread.title}”</strong>
      <p>
        {visibility} {helper}
      </p>
    </div>
  );
}

function WelcomeActions({
  state,
  api,
  thread,
  onDismiss,
}: {
  state: ShellState;
  api: ShellApi;
  thread: IThreadSummary;
  onDismiss: () => void;
}) {
  const useDraft = (text: string) => {
    if (thread.readOnly || state.composer.trim()) return;
    api.setComposer(text);
    api.requestComposerFocus(thread.id);
  };
  return (
    <div className="shell-onboarding-actions">
      {!thread.readOnly ? (
        <>
          <Button
            variant="default"
            onClick={() => useDraft(teammateCatchUpDraft(thread.title))}
          >
            Catch me up
          </Button>
          <Button onClick={() => useDraft(teammateReplyDraft(thread.title))}>
            Help me reply
          </Button>
        </>
      ) : null}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss thread welcome"
        onClick={onDismiss}
      >
        <XIcon size={14} aria-hidden="true" />
      </Button>
    </div>
  );
}

const welcomeKeyOf = (state: ShellState, thread: IThreadSummary) => {
  const userId = state.me?.user.id;
  if (!userId || thread.kind !== "thread") return null;
  if (capabilitiesForThread(state.me, state.home, thread).principal)
    return null;
  return storageKey(userId, thread.id);
};

export function ThreadWelcome({
  state,
  api,
  thread,
}: {
  state: ShellState;
  api: ShellApi;
  thread: IThreadSummary;
}) {
  const key = welcomeKeyOf(state, thread);
  const [dismissedKey, setDismissedKey] = React.useState<string | null>(null);
  if (!key || dismissedKey === key || readDismissed(key)) return null;
  const dismiss = () => {
    writeDismissed(key);
    setDismissedKey(key);
  };
  return (
    <section className="shell-thread-welcome" aria-label="Thread welcome">
      <WelcomeCopy thread={thread} />
      <WelcomeActions
        state={state}
        api={api}
        thread={thread}
        onDismiss={dismiss}
      />
    </section>
  );
}
