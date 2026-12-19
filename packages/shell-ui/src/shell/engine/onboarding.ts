import type {
  IOnboarding,
  IOnboardingDraft,
  IOnboardingPatch,
  IOnboardingStep,
  IProfile,
  IThreadSummary,
} from "@uikit/shell-api/contracts";

export const labels = {
  goal: "First task",
  audience: "Audience",
  responsibility: "Your role",
  preference: "How Breezy can help",
};
export const principalSteps: IOnboardingStep[] = [
  "welcome",
  "interview",
  "style",
  "preferences",
  "invite",
  "finish",
];
export const memberSteps: IOnboardingStep[] = [
  "welcome",
  "interview",
  "preferences",
  "finish",
];

export const stepsFor = (principal: boolean) =>
  principal ? principalSteps : memberSteps;

export const stepAllowed = (
  principal: boolean,
  step: IOnboardingStep,
): boolean => (step !== "style" && step !== "invite" ? true : principal);

export const onboardingDraftProfile = (record: IOnboarding): IProfile =>
  record.draft.profile ?? record.profile;

export const onboardingPatch = (
  record: IOnboarding,
  changes: Omit<IOnboardingPatch, "revision">,
): IOnboardingPatch => ({
  revision: record.revision,
  flowVersion: record.flowVersion,
  ...changes,
});

export const resumeStep = (
  record: IOnboarding,
  principal: boolean,
): IOnboardingStep => {
  if (record.status === "completed" && record.step === "finish")
    return "finish";
  return stepsFor(principal).includes(record.step) ? record.step : "welcome";
};

export const sidebarOnboardingLabel = (record: IOnboarding | null) => {
  if (!record || record.status === "not_started") return "Set up Breezy";
  if (record.status === "in_progress") return "Resume setup";
  return "Set up Breezy";
};

export const shouldShowThreadWelcome = (
  record: IOnboarding | null,
  principal: boolean,
  thread: Pick<IThreadSummary, "kind"> | null | undefined,
) =>
  Boolean(
    record &&
    !principal &&
    thread?.kind === "thread" &&
    record.status === "not_started",
  );

export const shareableThreads = (
  threads: readonly IThreadSummary[],
): IThreadSummary[] =>
  threads.filter(thread => thread.kind === "thread" && !thread.readOnly);

const sentence = (value: string) =>
  /[.!?]$/.test(value) ? value : value + ".";
export const cosDraft = (profile: IProfile) => {
  if (!profile.goal) return "";
  return [
    sentence(profile.goal),
    ...[profile.audience, profile.responsibility, profile.preference].flatMap(
      value => (value ? [sentence(value)] : []),
    ),
    "Ask me for any missing context first.",
  ].join(" ");
};

// Suggestions for a shared composer must never quote private answers.
export const memberSuggestion = (
  { goal = "", preference = "" }: IProfile,
  threadTitle = "",
) => {
  if (/review/i.test(goal)) {
    return /risk/i.test(preference)
      ? "Which risks still need a decision? I can review those first."
      : "I can review the latest draft. Which part would benefit most from a second look?";
  }
  if (/catch up/i.test(goal))
    return "I’m catching up. What’s been decided, and where can I help next?";
  return threadTitle.trim()
    ? `I’m here to help with ${threadTitle.trim()}. What should I pick up first?`
    : "I’m here to help. What should I pick up first?";
};

export const draftForRole = (
  principal: boolean,
  profile: IProfile,
  threadTitle = "",
) => (principal ? cosDraft(profile) : memberSuggestion(profile, threadTitle));

export const initialStyleGuideDraft = (
  record: IOnboarding,
): { name: string; content: string } => {
  const draft: IOnboardingDraft["styleGuide"] | undefined =
    record.draft.styleGuide;
  if (draft) return draft;
  return { name: "DESIGN.md", content: "" };
};
