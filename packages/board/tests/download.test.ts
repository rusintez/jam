import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import { downloadUrl, fileSlug } from "../src/board/download";

afterEach(() => vi.restoreAllMocks());

describe("download", () => {
  it("removes the anchor even when click throws", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("blocked");
    });
    assert.throws(() => downloadUrl("/x", "x.png"), /blocked/);
    assert.equal(document.querySelectorAll("a").length, 0);
  });

  it("builds bounded, filesystem-safe slugs", () => {
    assert.equal(fileSlug("  Hello, World!  "), "hello-world");
    assert.equal(fileSlug("Café plan"), "cafe-plan");
    assert.equal(fileSlug("日本語"), "board");
    assert.equal(fileSlug("x".repeat(200)).length, 80);
    assert.equal(fileSlug(`${"x".repeat(79)} y`), "x".repeat(79));
  });

  it("clicks a connected anchor and removes it", () => {
    let connected = false;
    let filename = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      connected = this.isConnected;
      filename = this.download;
      assert.match(this.href, /\/api\/export$/);
    });
    downloadUrl("/api/export", "board.png");
    assert.equal(connected, true);
    assert.equal(filename, "board.png");
    assert.equal(document.querySelectorAll("a").length, 0);
  });
});
