// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, it, vi } from "vitest";
import type {
  IOnboarding,
  IOnboardingPatch,
  ISetupHelp,
} from "@uikit/shell-api/contracts";
import {
  OnboardingProvider,
  useOnboarding,
} from "../src/shell/ui/onboarding/OnboardingProvider";
import { SetupThread } from "../src/shell/ui/onboarding/SetupThread";
import { ThemeProvider } from "../src/shell/ui/theme";

vi.mock("@/components/ui/sidebar", () => ({ SidebarTrigger: () => null }));
let root: Root;
let saved: IOnboarding;
const prompt = {
  field: "audience",
  question: "Who needs the Friday update?",
  example: "I write for the founders so they can unblock decisions.",
};
const assistSetup = vi.fn(async (input: ISetupHelp) =>
  input.mode === "write" ? { reply: "I need a weekly update." } : { prompt },
);
const saveOnboarding = vi.fn(async (_: string, patch: IOnboardingPatch) => {
  saved = {
    ...saved,
    ...JSON.parse(JSON.stringify(patch)),
    revision: saved.revision + 1,
  };
  return saved;
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  saved = {
    revision: 0,
    flowVersion: 1,
    step: "welcome",
    status: "not_started",
    skipped: [],
    draft: {},
    profile: {},
    autoStart: true,
  };
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function Current() {
  const { open, openOnboarding } = useOnboarding();
  return open
    ? createElement(SetupThread)
    : createElement("button", { onClick: () => openOnboarding() }, "Resume");
}

const mount = async (role = "principal") => {
  const transport = {
    getOnboarding: async () => saved,
    saveOnboarding,
    assistSetup: (_: string, input: ISetupHelp) => assistSetup(input),
  };
  const state = {
    me: { user: { id: "u" } },
    home: {
      role,
      workspace: { id: "w", name: "Team" },
      projects: [],
      threads: [],
    },
  };
  const provider = createElement(
    OnboardingProvider,
    {
      transport: transport as never,
      state: state as never,
      api: {} as never,
    } as never,
    createElement(Current),
  );
  await act(async () =>
    root.render(
      createElement(
        MemoryRouter,
        {},
        createElement(ThemeProvider, null, provider),
      ),
    ),
  );
};
const click = async (name: string) => {
  const button = Array.from(document.querySelectorAll("button")).find(
    node =>
      node.textContent.trim() === name ||
      (name === "Try this draft" && node.textContent.startsWith(name)) ||
      (name === "That’s enough" && node.textContent.startsWith(name)) ||
      node.getAttribute("aria-label") === name,
  );
  assert.ok(button, name + " missing from " + document.body.textContent);
  await act(async () => button.click());
};
const reply = () => document.querySelector("textarea")!;

it("keeps suggestions editable and resumes a private follow-up without asking twice", async () => {
  await mount();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await click("Try this draft");
  assert.match(reply().value, /team notes/);
  assert.equal(saveOnboarding.mock.calls.length, 0);
  await click("Polish my reply");
  assert.equal(reply().value, "I need a weekly update.");
  await click("Undo");
  assert.match(reply().value, /team notes/);
  await click("Send reply");
  assert.match(document.body.textContent!, /Who needs the Friday update/);
  assert.deepEqual(saved.profile, {});
  await click("Finish later");
  await click("Resume");
  assert.match(document.body.textContent!, /Who needs the Friday update/);
  await click("Try this draft");
  await click("Send reply");
  assert.equal(assistSetup.mock.calls.length, 2);
  await click("Save and finish");
  assert.equal(saved.profile.audience, prompt.example);
  assert.deepEqual(saved.draft, {});
  assert.equal(saved.status, "completed");
});

it("opens tools directly, returns to the same conversation and requires explicit publication", async () => {
  await mount();
  await click("Build my company guide");
  assert.ok(document.querySelector('input[name="company-style-guide-url"]'));
  await click("Later");
  await click("Adjust my preferences");
  assert.ok(document.querySelector('[aria-label="Workspace approval policy"]'));
  await click("Looks good");
  assert.deepEqual(saved.draft.topics, ["style", "preferences"]);
  assert.equal(assistSetup.mock.calls.length, 0);
  await click("Finish");
  assert.equal(saved.status, "completed");
});

it("keeps member setup short when the assistant is unavailable", async () => {
  saved.autoStart = false;
  await mount("member");
  await click("Resume");
  assert.doesNotMatch(
    document.body.textContent!,
    /Invite teammates|Build my company/,
  );
  assistSetup.mockRejectedValueOnce(new Error("offline"));
  await click("Help me write");
  assert.match(reply().value, /catch up/);
  assistSetup.mockRejectedValueOnce(new Error("offline"));
  await click("Send reply");
  await click("That’s enough");
  await click("Save profile");
  await click("Adjust my preferences");
  assert.doesNotMatch(document.body.textContent!, /Tool approvals/);
  await click("Looks good");
  await click("Finish");
  assert.equal(saved.status, "completed");
});
