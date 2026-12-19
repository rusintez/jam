import assert from "node:assert/strict";
import { it } from "vitest";
import type { IOnboarding, IThreadSummary } from "@uikit/shell-api/contracts";
import {
  cosDraft,
  draftForRole,
  firstInterviewIndex,
  initialStyleGuideDraft,
  labels,
  memberSteps,
  memberSuggestion,
  nextStep,
  onboardingDraftProfile,
  onboardingPatch,
  principalSteps,
  questions,
  resumeStep,
  shareableThreads,
  shouldShowThreadWelcome,
  sidebarOnboardingLabel,
  starter,
  stepAllowed,
  stepPosition,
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

it("shortens the principal interview when the task includes role and audience", () => {
  assert.deepEqual(
    questions(true, "I run operations and update founders").map(q => q.field),
    ["goal", "preference"],
  );
  assert.equal(questions(true, "Planning").length, 4);
  assert.equal(
    questions(true, "Research").at(-1)?.title.includes("decision"),
    true,
  );
  assert.deepEqual(
    questions(true, " ").map(q => q.field),
    ["goal", "responsibility"],
  );
  assert.deepEqual(
    questions(true, " ", ["goal"]).map(q => q.field),
    ["responsibility"],
  );
  assert.deepEqual(
    questions(true, "Planning", ["audience", "responsibility"]).map(
      q => q.field,
    ),
    ["goal", "preference"],
  );
});

it("keeps member interviews short and adapts to the selected work", () => {
  assert.deepEqual(questions(false, "Review")[1]?.choices, [
    "Accuracy",
    "Tone",
    "Risks",
  ]);
  assert.match(questions(false, "Catch up")[1]!.title, /catch up/);
  for (const goal of ["", "Create", "Coordinate", "Unexpected task"])
    assert.equal(questions(false, goal).length, 2);
  assert.deepEqual(
    questions(false, "Review", ["preference"]).map(q => q.field),
    ["goal"],
  );
});

it("finds the first unanswered question for resume and review", () => {
  assert.equal(firstInterviewIndex(true, {}, []), 0);
  assert.equal(firstInterviewIndex(true, { goal: "Planning" }, []), 1);
  assert.equal(
    firstInterviewIndex(true, { goal: "Planning", audience: "Customers" }, []),
    2,
  );
  assert.equal(
    firstInterviewIndex(
      true,
      {
        goal: "Planning",
        audience: "Customers",
        responsibility: "Ops",
        preference: "Clear",
      },
      [],
    ),
    4,
  );
  assert.equal(firstInterviewIndex(false, {}, ["goal"]), 0);
});

it("computes role-specific steps and resume behavior", () => {
  assert.deepEqual(stepsFor(true), principalSteps);
  assert.deepEqual(stepsFor(false), memberSteps);
  assert.deepEqual(stepPosition(true, "interview"), { index: 1, total: 6 });
  assert.deepEqual(stepPosition(false, "welcome"), { index: 0, total: 4 });
  assert.equal(nextStep(true, "invite"), "finish");
  assert.equal(nextStep(true, "finish"), "finish");
  assert.equal(nextStep(false, "preferences"), "finish");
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
  assert.equal(starter({}), "");
  assert.equal(
    starter({ goal: "Review", preference: "Risks" }),
    "Help me with this task — Review. Focus on Risks.",
  );
  assert.equal(
    starter({
      goal: "Review",
      audience: "Customers",
      responsibility: "Ops",
      preference: "Risks",
    }),
    "Help me with this task — Review. Audience — Customers. My role — Ops. Focus on Risks.",
  );
  assert.equal(cosDraft({}), "");
  assert.equal(
    cosDraft({ goal: "Team updates" }),
    "Help me make progress on: Team updates. Ask me for any missing context first.",
  );
  assert.equal(
    cosDraft({
      goal: "Team updates",
      audience: "Leadership",
      responsibility: "Ops",
      preference: "Decisions first",
    }),
    "Help me make progress on: Team updates. Audience: Leadership. What I own: Ops. How to help: Decisions first. Ask me for any missing context first.",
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
    "Which launch risks still need a decision? I can review those first.",
  );
  assert.equal(
    memberSuggestion({ goal: "Review", preference: "Tone" }),
    "I'm here to help with Review. Can we start with Tone?",
  );
  assert.equal(
    memberSuggestion({ goal: "Create" }),
    "I'm here to help with Create. What should I pick up first?",
  );
  assert.equal(
    memberSuggestion({}, "Launch brief"),
    "I'm here to help with Launch brief. What should I pick up first?",
  );
  assert.equal(
    memberSuggestion({}),
    "I'm here to help. What should I pick up first?",
  );
});
