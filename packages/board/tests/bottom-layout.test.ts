import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { bottomBarLayout } from "../src/board/chrome/bottom-layout";

describe("mobile bottom bar layout", () => {
  it("keeps all tools on desktop widths", () => {
    const layout = bottomBarLayout(1024, true);
    assert.equal(layout.compact, false);
    assert.equal(layout.overflowTools.length, 0);
    assert.equal(layout.visibleTools.length, 9);
  });

  it("keeps comment visible on typical phone widths", () => {
    const phone = bottomBarLayout(390, true);
    assert.equal(phone.compact, true);
    assert.ok(phone.visibleTools.includes("comment"));
    assert.ok(phone.visibleTools.includes("select"));
    assert.ok(phone.overflowTools.includes("images"));
    assert.ok(phone.overflowTools.includes("icons"));
    const narrow = bottomBarLayout(320, true);
    assert.ok(narrow.visibleTools.includes("comment"));
    assert.ok(narrow.overflowTools.includes("text"));
  });

  it("handles read-only and no-comment boards", () => {
    const readOnly = bottomBarLayout(390, true, true);
    assert.deepEqual(readOnly.visibleTools, ["comment"]);
    assert.deepEqual(readOnly.overflowTools, []);
    const noComments = bottomBarLayout(390, false);
    assert.ok(!noComments.visibleTools.includes("comment"));
    assert.ok(!noComments.overflowTools.includes("comment"));
    assert.deepEqual(bottomBarLayout(390, false, true).visibleTools, []);
  });

  it("collapses everything except primary tools on very narrow widths", () => {
    const withActions = bottomBarLayout(460, true, false, true);
    assert.ok(withActions.compact);
    assert.ok(withActions.overflowTools.length > 0);
    assert.ok(
      withActions.visibleTools.length <
        bottomBarLayout(460, true, false, false).visibleTools.length,
    );
    const layout = bottomBarLayout(260, true);
    assert.deepEqual(layout.visibleTools, ["select", "sticky"]);
    assert.ok(layout.overflowTools.includes("comment"));
  });
});
