import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  paletteItemScore,
  rankPaletteEntries,
  type IPaletteSearchable,
} from "../src/shell/engine/palette-search";

describe("palette search scoring", () => {
  it("ranks direct title matches above fuzzy titles and details", () => {
    const directTitle = paletteItemScore("323", "Linear ABC-323 fix", [
      "mentions 3 and 2",
    ]);
    const fuzzyTitle = paletteItemScore("323", "L3...2...3 roadmap");
    const directDetail = paletteItemScore("323", "Other thread", [
      "Linear ABC-323 fix",
    ]);
    const fuzzyDetail = paletteItemScore("323", "Other thread", [
      "mentions 3 then 2 then 3",
    ]);
    assert.ok(directTitle > fuzzyTitle);
    assert.ok(fuzzyTitle > directDetail);
    assert.ok(directDetail > fuzzyDetail);
    assert.ok(fuzzyDetail > 0);
  });

  it("orders exact, prefix, word-boundary, and substring title matches", () => {
    const exact = paletteItemScore("323", "323");
    const prefix = paletteItemScore("323", "323 planning");
    const boundary = paletteItemScore("323", "Linear ABC-323 fix");
    const substring = paletteItemScore("323", "abc323def");
    assert.ok(exact > prefix);
    assert.ok(prefix > boundary);
    assert.ok(boundary > substring);
    assert.ok(substring > 0);
  });

  it("matches multi-word queries across title and details", () => {
    const titleMatch = paletteItemScore("linear 323", "LINEAR ABC-323 fix", [
      "summary",
    ]);
    const splitMatch = paletteItemScore("linear 323", "Linear docs", [
      "ticket 323",
    ]);
    assert.ok(titleMatch > splitMatch);
    assert.ok(splitMatch > 0);
    assert.equal(paletteItemScore("linear 999", "Linear docs", ["323"]), 0);
  });
});

describe("palette search empty inputs", () => {
  it("returns zero for empty or unrelated queries", () => {
    assert.equal(paletteItemScore("", "Linear"), 0);
    assert.equal(paletteItemScore("   ", "Linear"), 0);
    assert.equal(paletteItemScore("zzz", "Linear ABC-323"), 0);
    assert.equal(paletteItemScore("323", "", []), 0);
    assert.ok(paletteItemScore("323", "", ["summary 323"]) > 0);
  });
});

const entry = (
  id: string,
  group: string,
  label: string,
  patch: Partial<IPaletteSearchable> = {},
): IPaletteSearchable => ({ id, group, label, ...patch });

describe("palette entry ranking", () => {
  it("keeps group and entry order for an empty query", () => {
    const entries = [
      entry("a1", "Accounts", "Switch to account: Mine"),
      entry("b1", "Threads", "Open thread: One"),
      entry("b2", "Threads", "Open thread: Two"),
      entry("c1", "Shared", "Open shared thread: Three"),
    ];
    const groups = rankPaletteEntries(entries, "");
    assert.deepEqual(
      groups.map(group => [group.heading, group.entries.map(item => item.id)]),
      [
        ["Accounts", ["a1"]],
        ["Threads", ["b1", "b2"]],
        ["Shared", ["c1"]],
      ],
    );
  });

  it("orders groups and entries by direct title score", () => {
    const entries = [
      entry("account", "Accounts", "Switch to account: Mine", {
        title: "Mine",
        keywords: "principal 3x2x3",
      }),
      entry("summary", "Threads", "Open thread: Misc", {
        title: "Misc",
        keywords: "old 323 notes",
      }),
      entry("title", "Shared", "Open shared thread: Linear", {
        title: "Linear ABC-323 fix",
      }),
    ];
    const groups = rankPaletteEntries(entries, "323");
    assert.deepEqual(
      groups.map(group => group.heading),
      ["Shared", "Threads", "Accounts"],
    );
    assert.deepEqual(
      groups.flatMap(group => group.entries.map(item => item.id)),
      ["title", "summary", "account"],
    );
  });
});

describe("palette entry ordering within a group", () => {
  it("sorts entries and drops non-matches", () => {
    const entries = [
      entry("detail", "Threads", "Open thread: Notes", {
        title: "Notes",
        hint: "ticket 323",
      }),
      entry("fuzzy", "Threads", "Open thread: L3-2-3", {
        title: "L3-2-3",
      }),
      entry("direct", "Threads", "Open thread: Ticket", {
        title: "Ticket 323",
      }),
      entry("none", "Threads", "Open thread: Other", {
        title: "Other",
      }),
    ];
    const groups = rankPaletteEntries(entries, "323");
    assert.deepEqual(
      groups[0]?.entries.map(item => item.id),
      ["direct", "fuzzy", "detail"],
    );
  });
});
