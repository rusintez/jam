import assert from "node:assert/strict";
import { it } from "vitest";
import {
  opening,
  requestedTopic,
  localWriting,
  localFollowup,
  followupFor,
  topicOrder,
} from "../src/shell/engine/setup-conversation";
import {
  guidePreviewInputs,
  emptyStyleGuideInputs,
} from "../src/shell/engine/onboarding-guide";
import { memberSuggestion } from "../src/shell/engine/onboarding";
import type { IOnboarding } from "@uikit/shell-api/contracts";

it("offers complete editable sentences, preserves notes and avoids extra questions when context is sufficient", () => {
  const prompt = opening(true);
  assert.equal(localWriting(prompt, ""), prompt.example);
  assert.equal(
    localWriting(prompt, "team updates"),
    "This week, I’d like help with team updates.",
  );
  assert.equal(localWriting(prompt, "we need a report"), "We need a report.");
  assert.equal(
    localFollowup({ goal: "Draft a report" }, true)?.field,
    "audience",
  );
  assert.match(
    localFollowup({ goal: "review a draft" }, false)!.question,
    /review/,
  );
  assert.match(localFollowup({ goal: "research" }, true)!.question, /decision/);
  assert.equal(followupFor({ goal: "help" }, true, { prompt: null }), null);
  assert.equal(
    localFollowup(
      {
        goal: "I’m preparing a report for the board with a focus on decisions and blockers for the new product launch.",
      },
      true,
    ),
    null,
  );
});
it("offers appropriate shortcuts and never echoes private answers in shared drafts", () => {
  const record = { profile: { goal: "Invite the team" } } as IOnboarding;
  assert.equal(topicOrder(true, record)[0], "invite");
  assert.deepEqual(topicOrder(false, record), ["preferences"]);
  assert.doesNotMatch(
    memberSuggestion({ goal: "secret notes", preference: "discuss salary" }),
    /secret|salary/,
  );
});
it("previews generated brand tokens without inserting arbitrary styles", () => {
  const result = guidePreviewInputs(
    "# Coast brand guidelines & component library\n--brand-color-primary: #123abc;\n--brand-color-text: invalid;",
    emptyStyleGuideInputs(),
  );
  assert.equal(result.primary, "#123abc");
  assert.equal(result.text, "");
  assert.equal(result.companyName, "Coast");
});

it("only opens role-appropriate controls on explicit requests", () => {
  assert.equal(requestedTopic("Help me invite my team", true), "invite");
  assert.equal(requestedTopic("Help me invite my team", false), null);
  assert.equal(requestedTopic("Create a style guide", true), "style");
  assert.equal(requestedTopic("Change my notifications", false), "preferences");
  assert.equal(requestedTopic("Review the team invite for Friday", true), null);
});
