import * as React from "react";
import { Button } from "@/components/ui/button";
import type {
  IOnboarding,
  IProfile,
  ISetupPrompt,
} from "@uikit/shell-api/contracts";
import { labels, onboardingDraftProfile } from "../../engine/onboarding";
import {
  activePrompt,
  followupFor,
  opening,
  requestedTopic,
  type ITopic,
} from "../../engine/setup-conversation";
import { useOnboarding } from "./OnboardingProvider";
import { ReplyComposer, useWritingHelp } from "./ReplyComposer";

type IProps = {
  record: IOnboarding;
  principal: boolean;
  onContinue: () => void;
  shortcuts: React.ReactNode;
  visit: (topic: ITopic) => Promise<void>;
};

export function ProfileMessages({
  record,
  principal,
}: Pick<IProps, "principal" | "record">) {
  const profile = onboardingDraftProfile(record);
  return (
    <>
      {Object.entries(profile).map(([key, text]) => {
        if (!text) return null;
        const followup = record.draft.followup;
        const question =
          followup?.field === key
            ? followup.question
            : labels[key as keyof IProfile];
        return (
          <React.Fragment key={key}>
            <p>{key === "goal" ? opening(principal).question : question}</p>
            <p className="setup-user">{text}</p>
          </React.Fragment>
        );
      })}
    </>
  );
}

function ProfileEditor({
  profile,
  change,
}: {
  profile: IProfile;
  change: (value: IProfile) => void;
}) {
  return (
    <details className="setup-edit">
      <summary>Edit my answers</summary>
      {(Object.keys(labels) as (keyof IProfile)[]).map(field => (
        <label key={field}>
          {labels[field]}
          <textarea
            rows={2}
            maxLength={500}
            value={profile[field] ?? ""}
            onChange={e =>
              change({ ...profile, [field]: e.target.value || undefined })
            }
          />
        </label>
      ))}
    </details>
  );
}

const useConversation = ({ record, principal, onContinue, visit }: IProps) => {
  const { save, closeDialog } = useOnboarding();
  const help = useWritingHelp();
  const active = React.useRef(true);
  React.useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const send = async (prompt: ISetupPrompt, text: string) => {
    const profile = { ...onboardingDraftProfile(record), [prompt.field]: text };
    const draft = { ...record.draft, profile };
    if (prompt.field === "goal") {
      const requested = requestedTopic(text, principal);
      if (requested) return visit(requested);
      draft.profileAfter = draft.topics?.length ?? 0;
      const result = await help({ mode: "followup", profile });
      draft.followup = followupFor(profile, principal, result);
    }
    if (active.current)
      await save({ step: "interview", status: "in_progress", draft });
  };
  const confirm = async (profile?: IProfile, finish = false) => {
    const ok = await save({
      step: "finish",
      status: finish ? "completed" : "in_progress",
      profile,
      draft: finish
        ? {}
        : { ...record.draft, profile: undefined, followup: undefined },
    });
    if (!ok) return;
    if (finish) await closeDialog();
    else onContinue();
  };
  return { send, confirm };
};

function ConfirmProfile({
  profile,
  confirm,
}: {
  profile: IProfile;
  confirm: ReturnType<typeof useConversation>["confirm"];
}) {
  const { busy } = useOnboarding();
  const [value, change] = React.useState(profile);
  return (
    <fieldset disabled={busy} className="shell-onboarding-step">
      <p>
        Should I remember these answers for your private suggestions? You can
        change them anytime in About me.
      </p>
      <ProfileEditor profile={value} change={change} />
      <div className="setup-options">
        <Button variant="default" onClick={() => void confirm(value)}>
          Save profile
        </Button>
        <Button onClick={() => void confirm(value, true)}>
          Save and finish
        </Button>
        <Button variant="ghost" onClick={() => void confirm()}>
          Discard changes
        </Button>
      </div>
    </fieldset>
  );
}

export function InterviewStep(props: IProps) {
  const { record, principal } = props;
  const { send, confirm } = useConversation(props);
  const [review, setReview] = React.useState(false);
  const prompt = activePrompt(record, principal);
  const profile = onboardingDraftProfile(record);
  if (!prompt || review)
    return <ConfirmProfile profile={profile} confirm={confirm} />;
  return (
    <>
      <p aria-live="polite">{prompt.question}</p>
      <ReplyComposer
        key={prompt.field}
        prompt={prompt}
        shortcuts={props.shortcuts}
        profile={profile}
        onReply={value => send(prompt, value)}
        onSkip={() =>
          prompt.field === "goal" ? void confirm() : setReview(true)
        }
      />
    </>
  );
}
