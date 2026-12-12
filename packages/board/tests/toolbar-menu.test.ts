import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { toggleToolbarMenu } from "../src/board/toolbar-menu";

describe("toolbar menu state", () => {
  it("opens a menu and closes it on the same action", () => {
    assert.equal(toggleToolbarMenu(null, "font"), "font");
    assert.equal(toggleToolbarMenu("font", "font"), null);
  });

  it("switches without keeping two menus open", () => {
    assert.equal(toggleToolbarMenu("font", "color"), "color");
    assert.equal(toggleToolbarMenu("link", "code"), "code");
  });
});
