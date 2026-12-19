import { z } from "zod";

const answer = z.string().trim().max(500).optional();
export const zProfile = z.strictObject({
  goal: answer,
  audience: answer,
  responsibility: answer,
  preference: answer,
});
export type IProfile = z.infer<typeof zProfile>;

export const zOnboardingStep = z.enum([
  "welcome",
  "interview",
  "style",
  "preferences",
  "invite",
  "finish",
]);
export type IOnboardingStep = z.infer<typeof zOnboardingStep>;

export const zOnboardingStatus = z.enum([
  "not_started",
  "in_progress",
  "completed",
  "dismissed",
]);
export type IOnboardingStatus = z.infer<typeof zOnboardingStatus>;

export const zOnboardingTopic = z.enum([
  "goal",
  "audience",
  "responsibility",
  "preference",
  "style",
  "invite",
]);
export type IOnboardingTopic = z.infer<typeof zOnboardingTopic>;

export const zOnboardingDraft = z.strictObject({
  profile: zProfile.optional(),
  styleGuide: z
    .strictObject({
      name: z.string().trim().max(160),
      content: z.string().trim().max(60_000),
    })
    .optional(),
});
export type IOnboardingDraft = z.infer<typeof zOnboardingDraft>;

export const zOnboarding = z.strictObject({
  revision: z.number().int().nonnegative(),
  flowVersion: z.number().int().positive(),
  step: zOnboardingStep,
  status: zOnboardingStatus,
  skipped: z.array(zOnboardingTopic).max(12),
  draft: zOnboardingDraft,
  profile: zProfile,
  autoStart: z.boolean(),
});
export type IOnboarding = z.infer<typeof zOnboarding>;

const savedStatus = z.enum(["in_progress", "completed", "dismissed"]);
export const zOnboardingPatch = z.strictObject({
  revision: z.number().int().nonnegative(),
  flowVersion: z.number().int().positive().optional(),
  step: zOnboardingStep.optional(),
  status: savedStatus.optional(),
  skipped: z.array(zOnboardingTopic).max(12).optional(),
  draft: zOnboardingDraft.optional(),
  profile: zProfile.optional(),
});
export type IOnboardingPatch = z.infer<typeof zOnboardingPatch>;
