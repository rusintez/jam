import assert from "node:assert/strict";
import { it } from "vitest";
import type { IOnboarding, IThreadSummary } from "@uikit/shell-api/contracts";
import {
  cosDraft,
  draftForRole,
  initialStyleGuideDraft,
  labels,
  memberSteps,
  memberSuggestion,
  onboardingDraftProfile,
  onboardingPatch,
  principalSteps,
  resumeStep,
  shareableThreads,
  shouldShowThreadWelcome,
  sidebarOnboardingLabel,
  stepAllowed,
  stepsFor,
} from "../src/shell/engine/onboarding";

const thread = (
  id: string,
  overrides: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id,
  workspaceId: "w",
  projectId: null,
  kind: "thread",
  title: id,
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
  ...overrides,
});

const record = (input: Partial<IOnboarding> = {}): IOnboarding => ({
  revision: 0,
  flowVersion: 1,
  step: "welcome",
  status: "not_started",
  skipped: [],
  draft: {},
  profile: {},
  autoStart: false,
  ...input,
});

it("computes role-specific steps and resume behavior", () => {
  assert.deepEqual(stepsFor(true), principalSteps);
  assert.deepEqual(stepsFor(false), memberSteps);
  assert.equal(stepAllowed(true, "style"), true);
  assert.equal(stepAllowed(true, "invite"), true);
  assert.equal(stepAllowed(false, "style"), false);
  assert.equal(stepAllowed(false, "invite"), false);
  assert.equal(stepAllowed(false, "preferences"), true);
  assert.equal(
    resumeStep(record({ status: "completed", step: "finish" }), true),
    "finish",
  );
  assert.equal(
    resumeStep(record({ status: "in_progress", step: "style" }), true),
    "style",
  );
  assert.equal(
    resumeStep(record({ status: "in_progress", step: "style" }), false),
    "welcome",
  );
  assert.equal(
    resumeStep(record({ step: "bogus" as IOnboarding["step"] }), true),
    "welcome",
  );
});

it("derives onboarding status helpers and shareable threads", () => {
  assert.equal(sidebarOnboardingLabel(null), "Set up Breezy");
  assert.equal(sidebarOnboardingLabel(record()), "Set up Breezy");
  assert.equal(
    sidebarOnboardingLabel(record({ status: "in_progress" })),
    "Resume setup",
  );
  assert.equal(
    sidebarOnboardingLabel(record({ status: "completed" })),
    "Set up Breezy",
  );
  assert.equal(shouldShowThreadWelcome(record(), false, thread("t1")), true);
  assert.equal(shouldShowThreadWelcome(record(), true, thread("t1")), false);
  assert.equal(
    shouldShowThreadWelcome(record(), false, thread("t1", { kind: "cos" })),
    false,
  );
  assert.equal(
    shouldShowThreadWelcome(
      record({ status: "in_progress" }),
      false,
      thread("t1"),
    ),
    false,
  );
  assert.equal(shouldShowThreadWelcome(null, false, thread("t1")), false);
  assert.equal(shouldShowThreadWelcome(record(), false, null), false);
  const threads = [
    thread("writable"),
    thread("readonly", { readOnly: true }),
    thread("cos", { kind: "cos" }),
  ];
  assert.deepEqual(
    shareableThreads(threads).map(item => item.id),
    ["writable"],
  );
});

it("derives draft records, patches, labels, and guide drafts", () => {
  assert.deepEqual(
    onboardingDraftProfile(
      record({
        draft: { profile: { goal: "Draft" } },
        profile: { goal: "Saved" },
      }),
    ),
    { goal: "Draft" },
  );
  assert.deepEqual(
    onboardingDraftProfile(record({ profile: { goal: "Saved" } })),
    { goal: "Saved" },
  );
  assert.deepEqual(
    onboardingPatch(record({ revision: 2, flowVersion: 1 }), {
      step: "interview",
    }),
    { revision: 2, flowVersion: 1, step: "interview" },
  );
  assert.equal(labels.goal, "First task");
  assert.deepEqual(
    initialStyleGuideDraft(
      record({ draft: { styleGuide: { name: "A.md", content: "# A" } } }),
    ),
    { name: "A.md", content: "# A" },
  );
  assert.deepEqual(initialStyleGuideDraft(record()), {
    name: "DESIGN.md",
    content: "",
  });
});

it("uses only reviewed fields for starter and role-specific drafts", () => {
  assert.equal(cosDraft({}), "");
  assert.equal(
    cosDraft({ goal: "Team updates" }),
    "Team updates. Ask me for any missing context first.",
  );
  assert.equal(
    cosDraft({
      goal: "Team updates",
      audience: "Leadership",
      responsibility: "Ops",
      preference: "Decisions first",
    }),
    "Team updates. Leadership. Ops. Decisions first. Ask me for any missing context first.",
  );
  assert.equal(
    draftForRole(true, { goal: "Planning" }),
    cosDraft({ goal: "Planning" }),
  );
  assert.equal(
    draftForRole(false, { goal: "Review" }, "Launch"),
    memberSuggestion({ goal: "Review" }, "Launch"),
  );
});

it("builds local member suggestions from reviewed fields", () => {
  assert.equal(
    memberSuggestion({ goal: "Review", preference: "Risks" }),
    "Which risks still need a decision? I can review those first.",
  );
  assert.equal(
    memberSuggestion({ goal: "Review", preference: "Tone" }),
    "I can review the latest draft. Which part would benefit most from a second look?",
  );
  assert.equal(
    memberSuggestion({ goal: "Create" }),
    "I’m here to help. What should I pick up first?",
  );
  assert.equal(
    memberSuggestion({}, "Launch brief"),
    "I’m here to help with Launch brief. What should I pick up first?",
  );
  assert.equal(
    memberSuggestion({}),
    "I’m here to help. What should I pick up first?",
  );
});
