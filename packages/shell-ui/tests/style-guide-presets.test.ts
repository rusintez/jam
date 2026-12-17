import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  filterDesignPresets,
  groupDesignPresets,
  type IDesignSystemPreset,
} from "../src/shell/engine/style-guide-presets";

const preset = (
  id: string,
  title: string,
  category: string,
  summary = "",
): IDesignSystemPreset => ({
  id,
  title,
  category,
  summary,
  content: `# ${title}\n`,
});

const presets = [
  preset("linear-app", "Linear", "Productivity & SaaS", "Precise purple"),
  preset("stripe", "Stripe", "Fintech & Crypto", "Clean gradients"),
  preset("notion", "Notion", "Productivity & SaaS", "Calm paper"),
  preset("minimal", "Minimal", "Modern & Minimal", "Whitespace"),
];

describe("design system presets", () => {
  it("filters by title, category, summary, and id", () => {
    assert.deepEqual(
      filterDesignPresets(presets, "purple").map(item => item.id),
      ["linear-app"],
    );
    assert.deepEqual(
      filterDesignPresets(presets, "productivity").map(item => item.id),
      ["linear-app", "notion"],
    );
    assert.deepEqual(
      filterDesignPresets(presets, "STRIPE").map(item => item.id),
      ["stripe"],
    );
    assert.equal(filterDesignPresets(presets, "  ").length, 4);
  });

  it("groups by category sorted by category and title", () => {
    const groups = groupDesignPresets(presets);
    assert.deepEqual(
      groups.map(group => group.category),
      ["Fintech & Crypto", "Modern & Minimal", "Productivity & SaaS"],
    );
    assert.deepEqual(
      groups[2].items.map(item => item.title),
      ["Linear", "Notion"],
    );
  });
});
