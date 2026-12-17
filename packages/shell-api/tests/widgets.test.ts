import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { parseWidgetArgs } from "../src/contracts";

describe("widget weather parsing", () => {
  it("parses weather payloads", () => {
    assert.deepEqual(
      parseWidgetArgs({
        kind: "weather",
        location: "San Francisco",
        temperature: 68,
        unit: "F",
        condition: "sunny",
        high: 72,
        low: 55,
      }),
      {
        kind: "weather",
        location: "San Francisco",
        temperature: 68,
        unit: "F",
        condition: "sunny",
        high: 72,
        low: 55,
        summary: undefined,
      },
    );
    assert.equal(parseWidgetArgs({ kind: "weather", location: "SF" }), null);
  });
});

describe("widget team and sites parsing", () => {
  it("parses team payloads with default status", () => {
    const team = parseWidgetArgs({
      kind: "team",
      title: "Core team",
      members: [{ name: "Alice", role: "Principal" }],
    });
    assert.equal(team?.kind, "team");
    if (team?.kind === "team") {
      assert.equal(team.members[0]?.status, "offline");
    }
    assert.equal(parseWidgetArgs({ kind: "team", members: [] }), null);
  });

  it("parses sites payloads and rejects invalid", () => {
    const sites = parseWidgetArgs({
      kind: "sites",
      sites: [{ title: "Demo", url: "https://demo.breezy.zsx.app/" }],
    });
    assert.equal(sites?.kind, "sites");
    if (sites?.kind === "sites") {
      assert.equal(sites.sites[0]?.status, "live");
    }
    assert.equal(parseWidgetArgs({ kind: "sites", sites: [] }), null);
    assert.equal(parseWidgetArgs({ kind: "unknown" }), null);
    assert.equal(parseWidgetArgs(null), null);
  });
});
