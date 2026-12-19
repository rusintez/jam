import assert from "node:assert/strict";
import { it } from "vitest";
import {
  buildStyleGuideMarkdown,
  emptyStyleGuideInputs,
  previewPalette,
  safeColor,
  sampleAnnouncement,
  styleGuideSourceLabel,
  styleGuideSummary,
} from "../src/shell/engine/onboarding-guide";

it("defaults and validates style guide inputs", () => {
  assert.deepEqual(emptyStyleGuideInputs(), {
    companyName: "",
    audience: "",
    voiceTraits: "",
    avoidWords: "",
    example: "",
    primary: "",
    secondary: "",
    surface: "",
    text: "",
    font: "",
    spacing: "",
    components: "",
  });
  assert.equal(emptyStyleGuideInputs("Acme").companyName, "Acme");
  assert.equal(safeColor(" #aabbcc "), "#aabbcc");
  assert.equal(safeColor("#aabbc"), "");
  assert.equal(safeColor("red"), "");
  assert.deepEqual(previewPalette(emptyStyleGuideInputs()), {
    primary: "#6d5efc",
    secondary: "#111827",
    surface: "#f8fafc",
    text: "#0f172a",
  });
  assert.deepEqual(
    previewPalette({
      ...emptyStyleGuideInputs(),
      primary: "#123456",
      secondary: "#abcdef",
      surface: "bad",
      text: "#000000",
    }),
    {
      primary: "#123456",
      secondary: "#abcdef",
      surface: "#f8fafc",
      text: "#000000",
    },
  );
});

it("builds deterministic markdown from only provided fields", () => {
  const minimal = buildStyleGuideMarkdown(emptyStyleGuideInputs());
  assert.match(minimal, /^# Company style guide/);
  assert.match(
    minimal,
    /> Voice and visual rules for work created for Company\./,
  );
  assert.equal(minimal.includes("## Brand voice"), false);
  assert.equal(minimal.includes("## Color"), false);
  assert.equal(minimal.includes("## Typography"), false);
  assert.equal(minimal.includes("## Spacing & components"), false);
  const full = buildStyleGuideMarkdown({
    companyName: "Acme",
    audience: "Customers",
    voiceTraits: "Plain, direct",
    avoidWords: "Avoid leverage",
    example: "Short and clear",
    primary: "#6d5efc",
    secondary: "not-a-color",
    surface: "#ffffff",
    text: "#111111",
    font: "Geist",
    spacing: "4/8/16",
    components: "8px radius",
  });
  assert.match(full, /# Acme style guide/);
  assert.match(full, /## Brand voice/);
  assert.match(full, /- Audience: Customers/);
  assert.match(full, /- Words to use or avoid: Avoid leverage/);
  assert.match(full, /## Color/);
  assert.match(full, /- Primary: #6d5efc/);
  assert.equal(full.includes("Secondary:"), false);
  assert.match(full, /## Typography/);
  assert.match(full, /## Spacing & components/);
  const fontOnly = buildStyleGuideMarkdown({
    ...emptyStyleGuideInputs(),
    font: "Geist",
  });
  assert.match(fontOnly, /## Typography/);
  assert.equal(fontOnly.includes("## Color"), false);
  assert.equal(fontOnly.includes("## Spacing & components"), false);
  const spacingOnly = buildStyleGuideMarkdown({
    ...emptyStyleGuideInputs(),
    spacing: "8px",
  });
  assert.match(spacingOnly, /## Spacing & components/);
});

it("previews plain announcements based on voice and avoided words", () => {
  assert.equal(
    sampleAnnouncement(emptyStyleGuideInputs()),
    "Leverage our new dashboard to unlock weekly insights.",
  );
  assert.equal(
    sampleAnnouncement({
      ...emptyStyleGuideInputs(),
      avoidWords: "Avoid leverage",
    }),
    "See your weekly numbers in one place.",
  );
  assert.equal(
    sampleAnnouncement({
      ...emptyStyleGuideInputs(),
      voiceTraits: "Plain and clear",
    }),
    "See your weekly numbers in one place.",
  );
  assert.equal(
    sampleAnnouncement({ ...emptyStyleGuideInputs(), voiceTraits: "Warm" }),
    "Leverage our new dashboard to unlock weekly insights.",
  );
});

it("labels thread style guide sources and summaries", () => {
  assert.equal(styleGuideSourceLabel("project"), "Project");
  assert.equal(styleGuideSourceLabel("workspace"), "Company");
  assert.equal(styleGuideSourceLabel("none"), "No guide");
  assert.deepEqual(styleGuideSummary(null), {
    source: "none",
    label: "No guide",
    name: "",
  });
  assert.deepEqual(styleGuideSummary({ source: "none", guide: null }), {
    source: "none",
    label: "No guide",
    name: "",
  });
  assert.deepEqual(
    styleGuideSummary({
      source: "project",
      guide: {
        workspaceId: "w",
        projectId: "p",
        name: "DESIGN.md",
        content: "#",
        revision: 1,
        updatedAt: 2,
      },
    }),
    { source: "project", label: "Project", name: "DESIGN.md" },
  );
});
