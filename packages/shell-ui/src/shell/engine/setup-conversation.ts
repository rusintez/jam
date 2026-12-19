import type {
  IOnboarding,
  IOnboardingDraft,
  IProfile,
  ISetupPrompt,
  ISetupSuggestion,
} from "@uikit/shell-api/contracts";
import { onboardingDraftProfile } from "./onboarding";

export type ITopic = NonNullable<IOnboardingDraft["topics"]>[number];
export const topics: Record<ITopic, string> = {
  style: "Build my company guide",
  preferences: "Adjust my preferences",
  invite: "Invite teammates",
};

export const opening = (principal: boolean): ISetupPrompt => ({
  field: "goal",
  question: principal
    ? "What’s one thing you’d like me to help with this week?"
    : "What would you like to contribute here?",
  example: principal
    ? "I want to turn scattered team notes into a Friday update that highlights decisions and blockers."
    : "I’d like to catch up on recent decisions and see where I can help.",
});

const audience: ISetupPrompt = {
  field: "audience",
  question: "Who will read it, and what do they need to know?",
  example:
    "My team needs a quick summary of what changed, who owns each task and what’s due next.",
};
const preference: ISetupPrompt = {
  field: "preference",
  question: "What would a useful first result look like?",
  example:
    "Give me a short first draft, then flag anything you need me to confirm.",
};
const review: ISetupPrompt = {
  field: "preference",
  question: "What should I look for when we review the work?",
  example:
    "Flag risks and open questions first, then suggest specific edits I can make.",
};
const research: ISetupPrompt = {
  field: "preference",
  question: "What decision should this research help you make?",
  example:
    "I need to compare the options, see the trade-offs and decide which one to try first.",
};

const needsAudience = (goal: string) =>
  /update|report|brief|write|present/i.test(goal) &&
  !/\b(for|to my|founders?|team|customers?|clients?)\b/i.test(goal);

export const localFollowup = (
  profile: IProfile,
  principal: boolean,
): ISetupPrompt | null => {
  const goal = profile.goal ?? "";
  if (!goal || goal.split(/\s+/).length >= 18) return null;
  if (/review|feedback|check/i.test(goal)) return review;
  if (/research|compare|explore/i.test(goal)) return research;
  if (principal && needsAudience(goal)) return audience;
  return preference;
};

export const followupFor = (
  profile: IProfile,
  principal: boolean,
  result: ISetupSuggestion | null,
) => {
  if (result && "prompt" in result) return result.prompt;
  return localFollowup(profile, principal);
};

const unanswered = (profile: IProfile, prompt: ISetupPrompt | null) =>
  prompt && !profile[prompt.field] ? prompt : null;
export const activePrompt = (record: IOnboarding, principal: boolean) => {
  const profile = onboardingDraftProfile(record);
  if (!profile.goal) return opening(principal);
  const prompt = record.draft.followup;
  if (prompt === undefined) {
    if (!record.draft.profile || Object.keys(profile).length > 1) return null;
    const fallback = localFollowup(profile, principal);
    return fallback && !record.skipped.includes(fallback.field)
      ? fallback
      : null;
  }
  return unanswered(profile, prompt);
};

export const localWriting = (prompt: ISetupPrompt, text: string) => {
  const value = text.trim();
  if (!value) return prompt.example;
  if (/^(i |we |my |our |please |help |give |show )/i.test(value))
    return value[0]!.toUpperCase() + value.slice(1).replace(/[.!?]?$/, ".");
  const start = {
    goal: "This week, I’d like help with",
    audience: "I’m preparing this for",
    responsibility: "I’m responsible for",
    preference: "Please focus on",
  }[prompt.field];
  return `${start} ${value.replace(/[.!?]$/, "")}.`.slice(0, 500);
};

export const topicOrder = (
  principal: boolean,
  record: IOnboarding,
): ITopic[] => {
  if (!principal) return ["preferences"];
  const goal = record.profile.goal ?? "";
  if (/invite|collaborat|teammate|share/i.test(goal))
    return ["invite", "style", "preferences"];
  return ["style", "preferences", "invite"];
};

// Recognize explicit requests for a setup action. A normal description of work
// (including one mentioning teammates or a website) stays a profile reply.
export const requestedTopic = (
  text: string,
  principal: boolean,
): ITopic | null => {
  const request = text
    .trim()
    .toLowerCase()
    .replace(/^(?:please |help me |i want to |i’d like to |i'd like to )/, "")
    .replace(/[.!?]$/, "");
  if (
    /^(?:adjust|change|set up|show|edit) (?:my )?(?:preferences|notifications|settings|theme)$/.test(
      request,
    )
  )
    return "preferences";
  if (!principal) return null;
  if (
    /^(?:invite|add) (?:my |some )?(?:team|teammates|team members|coworkers|colleagues)$/.test(
      request,
    )
  )
    return "invite";
  if (
    /^(?:set up|build|create|import) (?:a |my |the )?(?:company |brand |style )?(?:guide|style guide|branding|brand guidelines)$/.test(
      request,
    )
  )
    return "style";
  return null;
};
