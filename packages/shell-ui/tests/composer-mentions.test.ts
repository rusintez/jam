import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  composerMessageParts,
  composerPlainText,
  encodeMentionToken,
  parseComposerValue,
  serializeComposerSegments,
} from "../src/shell/engine/composer-mentions";

const sitePart = {
  type: "mention" as const,
  kind: "site" as const,
  id: "site-1",
  label: "Q1 launch site",
};
const personPart = {
  type: "mention" as const,
  kind: "user" as const,
  id: "u-mila",
  label: "Mila Popova",
};

describe("composer mention tokens", () => {
  it("round-trips mentions mixed with text", () => {
    const value = `Review ${encodeMentionToken(sitePart)} before we ship`;
    const segments = parseComposerValue(value);
    assert.equal(segments.length, 3);
    assert.deepEqual(segments[0], { type: "text", text: "Review " });
    assert.deepEqual(segments[1], { type: "mention", part: sitePart });
    assert.equal(serializeComposerSegments(segments), value);
  });

  it("keeps tokens intact when labels contain token-like characters", () => {
    const tricky = {
      type: "mention" as const,
      kind: "file" as const,
      id: "file-@{m:}}",
      label: "Q1 brief @{m:fake} 100% [draft]",
    };
    const value = `Use ${encodeMentionToken(tricky)} now`;
    const segments = parseComposerValue(value);
    assert.equal(segments.length, 3);
    assert.deepEqual(segments[1], { type: "mention", part: tricky });
  });

  it("treats malformed tokens as plain text", () => {
    const cases = [
      "@{m:not-json}",
      "@{m:%5B%22site%22%5D}",
      "@{m:%5B1,2,3%5D}",
    ];
    for (const raw of cases) {
      assert.deepEqual(parseComposerValue(raw), [{ type: "text", text: raw }]);
    }
  });

  it("renders plain text for previews", () => {
    assert.equal(
      composerPlainText(
        `Ping ${encodeMentionToken(personPart)} about ${encodeMentionToken(sitePart)}`,
      ),
      "Ping @Mila Popova about @Q1 launch site",
    );
  });
});

describe("composer message parts", () => {
  it("builds interleaved parts and trims edge whitespace", () => {
    const value = `  Ask ${encodeMentionToken(personPart)} to review   `;
    const parts = composerMessageParts(value);
    assert.deepEqual(parts, [
      { type: "text", text: "Ask " },
      personPart,
      { type: "text", text: " to review" },
    ]);
  });

  it("merges adjacent text and keeps mention-only messages", () => {
    assert.deepEqual(composerMessageParts("  hello   world  "), [
      { type: "text", text: "hello   world" },
    ]);
    assert.deepEqual(composerMessageParts(encodeMentionToken(sitePart)), [
      sitePart,
    ]);
  });

  it("drops blank or whitespace-only composers", () => {
    assert.deepEqual(composerMessageParts(""), []);
    assert.deepEqual(composerMessageParts("   \n  "), []);
  });

  it("keeps text after a trailing mention", () => {
    const value = `${encodeMentionToken(sitePart)} + ${encodeMentionToken(personPart)}`;
    assert.deepEqual(composerMessageParts(value), [
      sitePart,
      { type: "text", text: " + " },
      personPart,
    ]);
  });
});
