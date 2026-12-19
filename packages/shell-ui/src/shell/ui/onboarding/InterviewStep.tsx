import * as React from "react";
import { Button } from "@/components/ui/button";
import type {
  IOnboarding,
  IOnboardingStep,
  IOnboardingTopic,
  IProfile,
} from "@uikit/shell-api/contracts";
import {
  draftForRole,
  firstInterviewIndex,
  labels,
  onboardingDraftProfile,
  questions,
  type IQuestion,
} from "../../engine/onboarding";
import { useOnboarding } from "./OnboardingProvider";

type IEditor = {
  profile: IProfile;
  change: (field: keyof IProfile, value: string) => void;
};

const AnswerField = ({
  field,
  profile,
  change,
  autoFocus,
}: IEditor & { field: keyof IProfile; autoFocus?: boolean }) => (
  <label className="grid gap-1 text-sm font-medium">
    {labels[field]}
    <textarea
      className="min-h-16 rounded-lg border bg-transparent p-2 text-base font-normal"
      maxLength={500}
      autoFocus={autoFocus}
      value={profile[field] ?? ""}
      onChange={event => change(field, event.target.value)}
    />
  </label>
);

const choicesFor = (field: keyof IProfile) => {
  if (field === "audience") return ["Customers", "Leadership", "My team"];
  if (field === "preference") return ["Accuracy", "Tone", "Risks"];
  return [];
};

function ChoiceRow({
  field,
  editor,
}: {
  field: keyof IProfile;
  editor: IEditor;
}) {
  const choices = choicesFor(field);
  if (choices.length === 0) return null;
  return (
    <div className="shell-onboarding-choices">
      {choices.map(choice => (
        <Button key={choice} onClick={() => editor.change(field, choice)}>
          {choice}
        </Button>
      ))}
    </div>
  );
}

function QuestionActions({
  index,
  busy,
  hasAnswer,
  onBack,
  onReview,
  onNext,
}: {
  index: number;
  busy: boolean;
  hasAnswer: boolean;
  onBack: () => void;
  onReview: () => void;
  onNext: () => void;
}) {
  return (
    <div className="shell-onboarding-actions">
      {index > 0 ? (
        <Button disabled={busy} onClick={onBack}>
          Back
        </Button>
      ) : null}
      <Button variant="ghost" disabled={busy} onClick={onReview}>
        Review now
      </Button>
      <Button variant="default" disabled={busy} onClick={onNext}>
        {hasAnswer ? "Next" : "Skip"}
      </Button>
    </div>
  );
}

function QuestionView({
  question,
  editor,
  index,
  busy,
  onBack,
  onReview,
  onNext,
}: {
  question: IQuestion;
  editor: IEditor;
  index: number;
  busy: boolean;
  onBack: () => void;
  onReview: () => void;
  onNext: () => void;
}) {
  return (
    <>
      <h3 aria-live="polite" className="shell-onboarding-question">
        {question.title}
      </h3>
      <div className="shell-onboarding-choices">
        {question.choices.map(choice => (
          <Button
            key={choice}
            disabled={busy}
            onClick={() => editor.change(question.field, choice)}
          >
            {choice}
          </Button>
        ))}
      </div>
      <AnswerField {...editor} field={question.field} autoFocus />
      <QuestionActions
        index={index}
        busy={busy}
        hasAnswer={Boolean(editor.profile[question.field]?.trim())}
        onBack={onBack}
        onReview={onReview}
        onNext={onNext}
      />
    </>
  );
}

function ReviewFields({ editor }: { editor: IEditor }) {
  return (
    <>
      {(Object.keys(labels) as (keyof IProfile)[]).map(field => (
        <div key={field} className="grid gap-1">
          <AnswerField {...editor} field={field} />
          <ChoiceRow field={field} editor={editor} />
        </div>
      ))}
    </>
  );
}

function ReviewPreview({
  principal,
  profile,
}: {
  principal: boolean;
  profile: IProfile;
}) {
  const draft = draftForRole(principal, profile);
  if (!draft) return null;
  return (
    <div className="shell-onboarding-preview">
      <strong>
        {principal ? "Private CoS starter draft" : "Suggested first message"}
      </strong>
      <p className="select-text whitespace-pre-wrap break-words">{draft}</p>
      <span className="shell-field-hint">
        {principal
          ? "Only you can see this draft in your private CoS thread."
          : "Visible to everyone in this thread when sent."}
      </span>
    </div>
  );
}

function ReviewView({
  editor,
  principal,
  staleGoal,
  busy,
  onBack,
  onDiscard,
  onSave,
}: {
  editor: IEditor;
  principal: boolean;
  staleGoal: boolean;
  busy: boolean;
  onBack: () => void;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return (
    <>
      <h3>What Breezy learned</h3>
      <p className="shell-onboarding-lead">
        Edit or remove any field. Nothing changes until you save the profile.
      </p>
      {staleGoal ? (
        <p role="status" className="shell-onboarding-stale">
          Your task changed. Check that your other answers still apply.
        </p>
      ) : null}
      <ReviewFields editor={editor} />
      <ReviewPreview principal={principal} profile={editor.profile} />
      <div className="shell-onboarding-actions">
        <Button disabled={busy} onClick={onBack}>
          Back to questions
        </Button>
        <Button disabled={busy} onClick={onDiscard}>
          Discard
        </Button>
        <Button variant="default" disabled={busy} onClick={onSave}>
          Save profile
        </Button>
      </div>
    </>
  );
}

const useInterviewState = (record: IOnboarding, principal: boolean) => {
  const [profile, setProfile] = React.useState<IProfile>(() =>
    onboardingDraftProfile(record),
  );
  const [skipped, setSkipped] = React.useState<IOnboardingTopic[]>(() =>
    record.skipped.filter(topic => topic in labels),
  );
  const [index, setIndex] = React.useState(() =>
    firstInterviewIndex(principal, profile, skipped),
  );
  const [review, setReview] = React.useState(
    () => index >= questions(principal, profile.goal ?? "", skipped).length,
  );
  const [staleGoal, setStaleGoal] = React.useState(false);
  const change = (field: keyof IProfile, value: string) => {
    if (
      field === "goal" &&
      (profile.audience || profile.responsibility || profile.preference)
    ) {
      setStaleGoal(true);
    }
    setProfile(current => ({ ...current, [field]: value || undefined }));
  };
  const back = () => {
    setReview(false);
    const list = questions(principal, profile.goal ?? "", skipped);
    setIndex(current => Math.max(0, Math.min(current - 1, list.length - 1)));
  };
  return {
    profile,
    setProfile,
    skipped,
    setSkipped,
    index,
    setIndex,
    review,
    setReview,
    staleGoal,
    setStaleGoal,
    change,
    back,
  };
};

type IInterviewState = ReturnType<typeof useInterviewState>;

const advanceField = (
  principal: boolean,
  profile: IProfile,
  skipped: IOnboardingTopic[],
  field: keyof IProfile,
  index: number,
) => {
  const value = profile[field]?.trim();
  const nextProfile: IProfile = value
    ? profile
    : { ...profile, [field]: undefined };
  const nextSkipped = value
    ? skipped.filter(topic => topic !== field)
    : [...new Set([...skipped, field as IOnboardingTopic])];
  const list = questions(principal, nextProfile.goal ?? "", nextSkipped);
  const current = list.findIndex(question => question.field === field);
  const nextIndex = current >= 0 ? current + 1 : Math.min(index, list.length);
  return {
    nextProfile,
    nextSkipped,
    nextIndex,
    done: nextIndex >= list.length,
  };
};

const useInterviewActions = (
  record: IOnboarding,
  principal: boolean,
  next: IOnboardingStep,
  onContinue: () => void,
  state: IInterviewState,
) => {
  const { save, busy } = useOnboarding();
  const saveNext = async (question: IQuestion | undefined) => {
    if (!question || busy) return;
    const result = advanceField(
      principal,
      state.profile,
      state.skipped,
      question.field,
      state.index,
    );
    state.setProfile(result.nextProfile);
    state.setSkipped(result.nextSkipped);
    const ok = await save({
      step: "interview",
      status: "in_progress",
      draft: { ...record.draft, profile: result.nextProfile },
      skipped: result.nextSkipped,
    });
    if (!ok) return;
    state.setIndex(result.nextIndex);
    if (result.done) state.setReview(true);
  };
  const saveProfile = async () => {
    if (busy) return;
    const ok = await save({
      step: next,
      status: "in_progress",
      profile: state.profile,
      draft: { ...record.draft, profile: undefined },
      skipped: state.skipped,
    });
    if (ok) onContinue();
  };
  return { saveNext, saveProfile };
};

const discardInterview = async (
  state: IInterviewState,
  record: IOnboarding,
  save: ReturnType<typeof useOnboarding>["save"],
) => {
  state.setProfile(record.profile);
  state.setSkipped([]);
  state.setStaleGoal(false);
  await save({
    step: "interview",
    status: "in_progress",
    draft: { ...record.draft, profile: undefined },
    skipped: [],
  });
};

function QuestionPhase({
  principal,
  question,
  editor,
  index,
  busy,
  onBack,
  onReview,
  onNext,
}: {
  principal: boolean;
  question: IQuestion;
  editor: IEditor;
  index: number;
  busy: boolean;
  onBack: () => void;
  onReview: () => void;
  onNext: () => void;
}) {
  return (
    <div className="shell-onboarding-step">
      <p className="shell-onboarding-progress">
        Up to {principal ? 4 : 2} questions · step {index + 1}
      </p>
      <QuestionView
        key={question.field}
        question={question}
        editor={editor}
        index={index}
        busy={busy}
        onBack={onBack}
        onReview={onReview}
        onNext={onNext}
      />
    </div>
  );
}

const useInterview = (
  record: IOnboarding,
  principal: boolean,
  next: IOnboardingStep,
  onContinue: () => void,
) => {
  const state = useInterviewState(record, principal);
  return {
    ...state,
    actions: useInterviewActions(record, principal, next, onContinue, state),
  };
};

export function InterviewStep({
  record,
  principal,
  next,
  onContinue,
}: {
  record: IOnboarding;
  principal: boolean;
  next: IOnboardingStep;
  onContinue: () => void;
}) {
  const { busy, save } = useOnboarding();
  const state = useInterview(record, principal, next, onContinue);
  const list = questions(principal, state.profile.goal ?? "", state.skipped);
  const question = list[state.index];
  const editor = { profile: state.profile, change: state.change };
  if (state.review || !question) {
    return (
      <div className="shell-onboarding-step">
        <ReviewView
          editor={editor}
          principal={principal}
          staleGoal={state.staleGoal}
          busy={busy}
          onBack={state.back}
          onDiscard={() => void discardInterview(state, record, save)}
          onSave={() => void state.actions.saveProfile()}
        />
      </div>
    );
  }
  return (
    <QuestionPhase
      principal={principal}
      question={question}
      editor={editor}
      index={state.index}
      busy={busy}
      onBack={state.back}
      onReview={() => state.setReview(true)}
      onNext={() => void state.actions.saveNext(question)}
    />
  );
}
