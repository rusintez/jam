import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { iconifyIconUrl } from "../src/board/iconify";

describe("iconify icon URLs", () => {
  it("builds valid URLs and tints", () => {
    assert.equal(
      iconifyIconUrl("uix", "visual-diff"),
      "https://api.iconify.design/uix/visual-diff.svg",
    );
    assert.equal(
      iconifyIconUrl("uix", "visual-diff", "#f0ece2"),
      "https://api.iconify.design/uix/visual-diff.svg?color=%23f0ece2",
    );
  });

  it("rejects invalid ids", () => {
    assert.equal(iconifyIconUrl("bad/prefix", "x"), null);
    assert.equal(iconifyIconUrl("uix", "x".repeat(101)), null);
  });
});
