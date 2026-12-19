import type {
  IOnboarding,
  IOnboardingDraft,
  IOnboardingPatch,
  IOnboardingStep,
  IOnboardingTopic,
  IProfile,
  IThreadSummary,
} from "@uikit/shell-api/contracts";

export const labels = {
  goal: "First task",
  audience: "Audience",
  responsibility: "Your role",
  preference: "How Breezy can help",
};
export type IQuestion = {
  field: keyof IProfile;
  title: string;
  choices: string[];
};

const focus = (goal: string) => {
  if (/review/i.test(goal)) return "What should your review focus on?";
  if (/catch up/i.test(goal)) return "What do you need to catch up on first?";
  if (/research/i.test(goal))
    return "What decision should this research help you make?";
  return "What would make this task easier?";
};

const openingQuestion = (principal: boolean): IQuestion =>
  principal
    ? {
        field: "goal",
        title:
          "What's one thing you'd like Breezy to take off your plate this week?",
        choices: [
          "Team updates",
          "Client deliverables",
          "Planning",
          "Research",
        ],
      }
    : {
        field: "goal",
        title: "What are you here to help with?",
        choices: ["Review", "Create", "Coordinate", "Catch up"],
      };

const roleQuestion: IQuestion = {
  field: "responsibility",
  title: "Which part of the work do you own?",
  choices: [],
};

const helpQuestion = (goal: string): IQuestion => ({
  field: "preference",
  title: focus(goal),
  choices: /review/i.test(goal) ? ["Accuracy", "Tone", "Risks"] : [],
});

const principalExtras = (goal: string) => {
  const audience: IQuestion = {
    field: "audience",
    title: "Who is this work for?",
    choices: ["Customers", "Leadership", "My team"],
  };
  const result: IQuestion[] = [];
  if (!/\b(founders?|clients?|customers?|leadership|my team)\b/i.test(goal))
    result.push(audience);
  if (!/\bi (run|lead|manage|own)\b/i.test(goal)) result.push(roleQuestion);
  return result;
};

const filterQuestions = (
  list: IQuestion[],
  principal: boolean,
  skipped: readonly IOnboardingTopic[],
) =>
  list
    .filter(question => !skipped.includes(question.field))
    .slice(0, principal ? 4 : 2);

export const questions = (
  principal: boolean,
  goal = "",
  skipped: readonly IOnboardingTopic[] = [],
): IQuestion[] => {
  const opening = openingQuestion(principal);
  if (!goal.trim()) {
    return filterQuestions([opening, roleQuestion], principal, skipped);
  }
  const help = helpQuestion(goal);
  if (!principal) {
    return filterQuestions([opening, help], principal, skipped);
  }
  return filterQuestions(
    [opening, ...principalExtras(goal), help],
    principal,
    skipped,
  );
};

export const firstInterviewIndex = (
  principal: boolean,
  profile: IProfile,
  skipped: readonly IOnboardingTopic[],
) => {
  const list = questions(principal, profile.goal ?? "", skipped);
  const index = list.findIndex(question => !profile[question.field]?.trim());
  return index >= 0 ? index : list.length;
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

export const stepPosition = (principal: boolean, step: IOnboardingStep) => {
  const steps = stepsFor(principal);
  const index = steps.indexOf(step);
  return { index: Math.max(index, 0), total: steps.length };
};

export const nextStep = (
  principal: boolean,
  step: IOnboardingStep,
): IOnboardingStep => {
  const steps = stepsFor(principal);
  return steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)] ?? "finish";
};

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

export const starter = (profile: IProfile) =>
  [
    profile.goal && `Help me with this task — ${profile.goal}.`,
    profile.audience && `Audience — ${profile.audience}.`,
    profile.responsibility && `My role — ${profile.responsibility}.`,
    profile.preference && `Focus on ${profile.preference}.`,
  ]
    .filter(Boolean)
    .join(" ");

export const cosDraft = (profile: IProfile) => {
  const goal = profile.goal?.trim();
  if (!goal) return "";
  const lines = [`Help me make progress on: ${goal}.`];
  if (profile.audience) lines.push(`Audience: ${profile.audience}.`);
  if (profile.responsibility)
    lines.push(`What I own: ${profile.responsibility}.`);
  if (profile.preference) lines.push(`How to help: ${profile.preference}.`);
  return `${lines.join(" ")} Ask me for any missing context first.`;
};

const cleanText = (value: string | undefined) => (value ? value.trim() : "");

const reviewSuggestion = (goal: string, preference: string) => {
  const relevant = /review/i.test(goal) && /risk/i.test(preference);
  return relevant
    ? "Which launch risks still need a decision? I can review those first."
    : null;
};

const goalSuggestion = (goal: string, preference: string) => {
  if (!goal) return null;
  return preference
    ? `I'm here to help with ${goal}. Can we start with ${preference}?`
    : `I'm here to help with ${goal}. What should I pick up first?`;
};

const titleSuggestion = (title: string) => {
  const clean = title.trim();
  return clean
    ? `I'm here to help with ${clean}. What should I pick up first?`
    : "I'm here to help. What should I pick up first?";
};

export const memberSuggestion = (profile: IProfile, threadTitle = "") => {
  const goal = cleanText(profile.goal);
  const preference = cleanText(profile.preference);
  const specific =
    reviewSuggestion(goal, preference) ?? goalSuggestion(goal, preference);
  if (specific) return specific;
  return titleSuggestion(threadTitle);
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
