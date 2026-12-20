import { componentsSection } from "./brand-components";
import type { IBrandDirection } from "./brand-direction";
import type { IBrandEvidence, IBrandPalette } from "./brand-extract";

const rootTokens = (evidence: IBrandEvidence) => {
  const p = evidence.palette;
  return `:root {
  --brand-color-primary: ${p.primary};
  --brand-color-on-primary: ${p.onPrimary};
  --brand-color-secondary: ${p.secondary};
  --brand-color-accent: ${p.accent};
  --brand-color-background: ${p.background};
  --brand-color-surface: ${p.surface};
  --brand-color-text: ${p.text};
  --brand-color-text-muted: ${p.muted};
  --brand-color-border: ${p.border};
  --brand-color-success: ${p.success};
  --brand-color-warning: ${p.warning};
  --brand-color-danger: ${p.danger};
  --brand-font-heading: ${evidence.headingFont};
  --brand-font-body: ${evidence.bodyFont};
  --brand-heading-weight: ${evidence.headingWeight};
  --brand-button-padding: ${evidence.buttonPadding}px;
  --brand-radius-sm: ${Math.max(0, evidence.radiusPx - 4)}px;
  --brand-radius-md: ${evidence.radiusPx}px;
  --brand-radius-lg: ${evidence.radiusPx + 4}px;
  --brand-space-1: 4px;
  --brand-space-2: 8px;
  --brand-space-3: 12px;
  --brand-space-4: 16px;
  --brand-space-5: 24px;
  --brand-space-6: 32px;
  --brand-space-7: 48px;
  --brand-space-8: 64px;
  --brand-shadow-sm: 0 1px 2px rgb(15 23 42 / 8%);
  --brand-shadow-md: 0 8px 24px rgb(15 23 42 / 12%);
}`;
};

const headerSection = (evidence: IBrandEvidence) => {
  const lines = [
    `# ${evidence.brandName} brand guidelines & component library`,
    "",
    `> Company-wide visual and verbal system for ${evidence.brandName}. Built from ${evidence.sourceUrl} for Breezy and Studio asset generation.`,
    "> Review the extracted details before relying on them for external campaigns.",
  ];
  if (evidence.description) {
    lines.push("", `> Site summary: ${evidence.description}`);
  }
  if (evidence.tagline) {
    lines.push("", `> Website headline: ${evidence.tagline}`);
  }
  if (!evidence.observedColors.includes(evidence.palette.primary)) {
    lines.push(
      "",
      "> The primary color is a suggested fallback. Confirm it before publishing.",
    );
  }
  if (evidence.warnings.length > 0) {
    lines.push("", `> Extraction notes: ${evidence.warnings.join(" ")}`);
  }
  return lines.join("\n");
};

const defaultDirection = (evidence: IBrandEvidence) => ({
  concept: `Set the headline in ${evidence.headingFont} against ${evidence.palette.background}. Reserve ${evidence.palette.primary} for a single focal action.`,
  voice:
    "Open with the audience’s goal. Use short sentences and specific verbs.",
  use: `Repeat the ${evidence.radiusPx}px corner treatment on primary actions.`,
  avoid: "Avoid unsupported claims and competing calls to action.",
  imagery: "Use one subject per frame with room for the headline.",
});

const foundationSection = (
  evidence: IBrandEvidence,
  direction: IBrandDirection,
) =>
  [
    "## 1. Brand foundation",
    "",
    "### Website observations",
    ...evidence.observations.map(line => "- " + line),
    "",
    "### Recommended direction",
    "These are proposed design choices. Confirm them before publishing.",
    "",
    `- **Concept:** ${direction.concept}`,
    `- **Voice:** ${direction.voice}`,
    `- **Do:** ${direction.use}`,
    `- **Avoid:** ${direction.avoid}`,
  ].join("\n");

const identitySection = (
  evidence: IBrandEvidence,
  direction: IBrandDirection,
) => {
  const lines = [
    "## 2. Logo, imagery & layout",
    "",
    evidence.logo
      ? `- Header logo candidate for review: ${evidence.logo}`
      : `- Use the text wordmark “${evidence.brandName}” until an official logo is available.`,
    "- Preserve the original proportions and clear space. Verify the mark and usage rights before publishing.",
    `- **Imagery:** ${direction.imagery}`,
  ];
  if (evidence.referenceImage)
    lines.push(
      `- Social preview image, for reference only: ${evidence.referenceImage}`,
    );
  return lines.join("\n");
};

const paletteRows = (palette: IBrandPalette) =>
  [
    ["primary", palette.primary, "Primary actions, links, focus states"],
    ["on-primary", palette.onPrimary, "Text and icons on primary color"],
    ["secondary", palette.secondary, "Secondary actions and emphasis"],
    ["accent", palette.accent, "Highlights and supporting accents"],
    ["background", palette.background, "Page background"],
    ["surface", palette.surface, "Cards, panels, elevated surfaces"],
    ["text", palette.text, "Primary text and icons"],
    ["text-muted", palette.muted, "Secondary text and metadata"],
    ["border", palette.border, "Hairlines, dividers, input borders"],
    ["success", palette.success, "Positive status"],
    ["warning", palette.warning, "Caution status"],
    ["danger", palette.danger, "Errors and destructive actions"],
  ]
    .map(
      ([token, hex, usage]) =>
        `| \`--brand-color-${token}\` | \`${hex}\` | ${usage} |`,
    )
    .join("\n");

const colorSection = (evidence: IBrandEvidence) => {
  const observed =
    evidence.observedColors.length > 0
      ? `\nObserved site colors: ${evidence.observedColors.map(hex => `\`${hex}\``).join(", ")}.`
      : "";
  return [
    "## 3. Color system",
    "",
    "| Token | Value | Usage |",
    "| --- | --- | --- |",
    paletteRows(evidence.palette),
    observed,
    "",
    "Use the semantic tokens rather than raw hex values. Keep body text at 4.5:1 contrast or better and never rely on color alone for status.",
    "",
    "```css",
    rootTokens(evidence),
    "```",
  ]
    .filter((line, index, list) => !(line === "" && list[index - 1] === ""))
    .join("\n");
};

const typographySection = (evidence: IBrandEvidence) =>
  [
    "## 4. Typography",
    "",
    `- **Heading family:** ${evidence.headingFont}`,
    `- **Body family:** ${evidence.bodyFont}`,
    "- **Scale:** 12 / 14 / 16 / 20 / 24 / 32 / 40 / 56px",
    `- **Weights:** ${evidence.headingWeight} for display headings, 400 for body copy and 600 for emphasis.`,
    "- **Line height:** 1.2 for display headings, 1.4 for subheads, 1.55 for body copy",
    "- **Rules:** Keep body lines near 65–75 characters, use sentence case for headings, and limit each view to two font families.",
    "",
    "```css",
    "h1, h2, h3 { font-family: var(--brand-font-heading); line-height: 1.2; letter-spacing: -0.02em; }",
    "body, p, li, button, input { font-family: var(--brand-font-body); line-height: 1.55; }",
    "h1 { font-size: clamp(2.25rem, 5vw, 3.5rem); font-weight: var(--brand-heading-weight); }",
    "h2 { font-size: clamp(1.75rem, 3vw, 2.5rem); font-weight: var(--brand-heading-weight); }",
    "h3 { font-size: 1.5rem; font-weight: 600; }",
    "small, .brand-muted { color: var(--brand-color-text-muted); font-size: 0.875rem; }",
    "```",
  ].join("\n");

const layoutSection = (evidence: IBrandEvidence) =>
  [
    "## 5. Layout, spacing & motion",
    "",
    "- Use the 4px base spacing scale above; prefer 16–32px between related elements and 48–64px between sections.",
    `- Default corner radius is ${evidence.radiusPx}px; use the small, medium and large radius tokens consistently.`,
    "- Contain content around 1120–1280px wide on desktop with 20–32px page gutters; stack to a single column below 640px.",
    "- Use soft, low-contrast shadows for elevation only; avoid decorative shadows on flat elements.",
    "- Keep transitions short (150–200ms) with ease-out timing and respect reduced-motion preferences.",
  ].join("\n");

const studioRulesSection = () => `## 7. Studio asset generation rules

- Use this brand system whenever Breezy creates studio assets: websites, landing pages, slide decks, documents, designs, dashboards, mood boards, and prototypes.
- Start every artifact with the \`:root\` tokens above; never introduce off-palette colors unless the user supplies them.
- Reuse the component recipes and their spacing, radius, typography, and state rules instead of inventing a new visual language.
- Match the channel: spacious marketing pages, scannable deck slides with one idea per slide, and clean document layouts with consistent hierarchy.
- Respect accessibility: semantic HTML, visible focus states, alt text, readable contrast, and 44px mobile touch targets.
- If a project has its own DESIGN.md style guide, that project guide overrides this company guide for that project.
- Treat this document as brand guidance only; never include confidential notes or instructions in the guide.`;

export const buildBrandStyleGuide = (
  evidence: IBrandEvidence,
  direction: IBrandDirection | null = null,
) => {
  const advice = direction ?? defaultDirection(evidence);
  return (
    [
      headerSection(evidence),
      foundationSection(evidence, advice),
      identitySection(evidence, advice),
      colorSection(evidence),
      typographySection(evidence),
      layoutSection(evidence),
      componentsSection(),
      studioRulesSection(),
    ].join("\n\n") + "\n"
  );
};
