// @vitest-environment jsdom
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  accountSwitchAriaShortcut,
  accountSwitchIndexFromEvent,
  accountSwitchShortcutLabel,
} from "../src/shell/engine/account-shortcuts";

const plainLabel = (value: string | null) =>
  (value ?? "").replace(/[\u2066\u2069]/g, "");

describe("account switch shortcuts", () => {
  it("labels the first nine accounts using platform shortcuts", () => {
    assert.equal(plainLabel(accountSwitchShortcutLabel(0, true)), "⌘1");
    assert.equal(plainLabel(accountSwitchShortcutLabel(8, true)), "⌘9");
    assert.equal(accountSwitchShortcutLabel(9, true), null);
    assert.equal(plainLabel(accountSwitchShortcutLabel(0, false)), "Ctrl+1");
    assert.equal(accountSwitchAriaShortcut(2, false), "Control+3");
  });

  it("maps modified digit presses to account indexes", () => {
    const metaOne = new KeyboardEvent("keydown", {
      key: "1",
      code: "Digit1",
      metaKey: true,
    });
    const ctrlOne = new KeyboardEvent("keydown", {
      key: "1",
      code: "Digit1",
      ctrlKey: true,
    });
    assert.equal(accountSwitchIndexFromEvent(metaOne, 3, true), 0);
    assert.equal(accountSwitchIndexFromEvent(ctrlOne, 3, true), -1);
    const ctrlTwo = new KeyboardEvent("keydown", {
      key: "2",
      code: "Digit2",
      ctrlKey: true,
    });
    assert.equal(accountSwitchIndexFromEvent(ctrlTwo, 3, false), 1);
    assert.equal(accountSwitchIndexFromEvent(ctrlTwo, 1, false), -1);
  });
});
