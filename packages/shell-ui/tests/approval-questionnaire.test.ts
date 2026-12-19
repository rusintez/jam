// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, it, vi } from "vitest";
import { ApprovalQuestionnaire } from "../src/shell/thread/ApprovalQuestionnaire";

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = (
  onResolve: (decision: "approved" | "denied") => Promise<void> | void,
) =>
  act(async () => {
    root.render(
      createElement(ApprovalQuestionnaire, {
        prompt: "Approve this action?",
        onResolve,
      }),
    );
  });

const selectChoice = (value: "approved" | "denied") =>
  act(async () => {
    const input = container.querySelector<HTMLInputElement>(
      `input[value="${value}"]`,
    );
    assert.ok(input);
    input.click();
  });

const submit = () =>
  act(async () => {
    const form = container.querySelector<HTMLFormElement>(
      '[data-slot="questionnaire"]',
    );
    assert.ok(form);
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });

it("submits the selected questionnaire decision", async () => {
  const decisions: string[] = [];
  await render(decision => {
    decisions.push(decision);
  });
  await selectChoice("approved");
  await submit();
  assert.deepEqual(decisions, ["approved"]);
});

it("shows an approval error when the decision request fails", async () => {
  await render(() => Promise.reject(new Error("Approval unavailable")));
  await selectChoice("denied");
  await submit();
  await act(async () => {});
  assert.match(container.textContent ?? "", /Approval unavailable/);
});
