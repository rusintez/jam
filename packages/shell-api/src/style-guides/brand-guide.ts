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
    lines.push("", `> Tagline observed on site: ${evidence.tagline}`);
  }
  if (evidence.warnings.length > 0) {
    lines.push("", `> Extraction notes: ${evidence.warnings.join(" ")}`);
  }
  return lines.join("\n");
};

const foundationSection = (evidence: IBrandEvidence) =>
  [
    "## 1. Brand foundation",
    "",
    `- **Brand:** ${evidence.brandName}`,
    `- **Website:** ${evidence.sourceUrl}`,
    `- **Positioning:** ${evidence.description || `Clear, confident communication for ${evidence.brandName} customers and partners.`}`,
    "- **Personality:** Professional, clear, modern, approachable",
    "- **Voice:** Lead with the audience outcome, use active voice, and keep sentences concise and specific.",
    "- **Do:** Name real product value, use consistent product names, and make the next action obvious.",
    "- **Avoid:** Hype, vague superlatives, unexplained acronyms, and visual clutter.",
  ].join("\n");

const identitySection = (evidence: IBrandEvidence) => {
  const lines = [
    "## 2. Logo, imagery & layout",
    "",
    "- Use the official logo or wordmark with generous clear space; never stretch, recolor, or place it on low-contrast imagery.",
    "- Prefer product-focused, authentic imagery with clear cropping and a calm background.",
    "- Keep layouts spacious, aligned to the spacing scale, and focused on one primary message per view.",
  ];
  if (evidence.referenceImage) {
    lines.push(`- Source site reference image: ${evidence.referenceImage}`);
  }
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
    "- **Weights:** 400 regular, 500 medium, 600 semibold, 700 bold",
    "- **Line height:** 1.2 for display headings, 1.4 for subheads, 1.55 for body copy",
    "- **Rules:** Keep body lines near 65–75 characters, use sentence case for headings, and limit each view to two font families.",
    "",
    "```css",
    "h1, h2, h3 { font-family: var(--brand-font-heading); line-height: 1.2; letter-spacing: -0.02em; }",
    "body, p, li, button, input { font-family: var(--brand-font-body); line-height: 1.55; }",
    "h1 { font-size: clamp(2.25rem, 5vw, 3.5rem); font-weight: 700; }",
    "h2 { font-size: clamp(1.75rem, 3vw, 2.5rem); font-weight: 700; }",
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

const buttonComponent = () => `### Buttons

Class names: \`.brand-btn\`, \`.brand-btn--primary\`, \`.brand-btn--secondary\`, \`.brand-btn--ghost\`, \`.brand-btn--sm\`.

\`\`\`css
.brand-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 20px; border: 1px solid transparent;
  border-radius: var(--brand-radius-md); font: 600 0.9375rem/1 var(--brand-font-body);
  cursor: pointer; transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.brand-btn:focus-visible { outline: 2px solid var(--brand-color-primary); outline-offset: 2px; }
.brand-btn--primary { background: var(--brand-color-primary); color: var(--brand-color-on-primary); }
.brand-btn--primary:hover { background: color-mix(in srgb, var(--brand-color-primary) 88%, black); }
.brand-btn--secondary { background: var(--brand-color-surface); color: var(--brand-color-text); border-color: var(--brand-color-border); }
.brand-btn--ghost { background: transparent; color: var(--brand-color-primary); }
.brand-btn--sm { min-height: 36px; padding: 0 12px; font-size: 0.875rem; }
.brand-btn:disabled { opacity: 0.5; cursor: not-allowed; }
\`\`\`

Use one primary action per view, place secondary actions beside it, and make destructive actions explicit.`;

const inputComponent = () => `### Inputs & fields

Class names: \`.brand-field\`, \`.brand-label\`, \`.brand-input\`, \`.brand-hint\`, \`.brand-error\`.

\`\`\`css
.brand-field { display: grid; gap: 6px; }
.brand-label { font-size: 0.875rem; font-weight: 600; color: var(--brand-color-text); }
.brand-input {
  min-height: 44px; width: 100%; padding: 10px 12px; box-sizing: border-box;
  border: 1px solid var(--brand-color-border); border-radius: var(--brand-radius-sm);
  background: var(--brand-color-surface); color: var(--brand-color-text);
  font: 400 1rem/1.4 var(--brand-font-body);
}
.brand-input:focus { outline: 2px solid var(--brand-color-primary); outline-offset: 1px; border-color: var(--brand-color-primary); }
.brand-hint { color: var(--brand-color-text-muted); font-size: 0.8125rem; }
.brand-error { color: var(--brand-color-danger); font-size: 0.8125rem; }
\`\`\`

Always pair inputs with visible labels and clear error guidance.`;

const cardComponent = () => `### Cards & surfaces

Class names: \`.brand-card\`, \`.brand-card__body\`, \`.brand-card__title\`.

\`\`\`css
.brand-card {
  background: var(--brand-color-surface); color: var(--brand-color-text);
  border: 1px solid var(--brand-color-border); border-radius: var(--brand-radius-lg);
  box-shadow: var(--brand-shadow-sm); padding: var(--brand-space-5);
}
.brand-card__title { margin: 0 0 8px; font: 600 1.125rem/1.3 var(--brand-font-heading); }
.brand-card__body { margin: 0; color: var(--brand-color-text-muted); }
\`\`\`

Group related content in cards; avoid nesting cards inside cards.`;

const navigationComponent = () => `### Navigation & headers

Class names: \`.brand-header\`, \`.brand-nav\`, \`.brand-nav__link\`, \`.brand-footer\`.

\`\`\`css
.brand-header {
  display: flex; align-items: center; justify-content: space-between; gap: 24px;
  min-height: 64px; padding: 0 24px; background: var(--brand-color-background);
  border-bottom: 1px solid var(--brand-color-border);
}
.brand-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 20px; }
.brand-nav__link { color: var(--brand-color-text-muted); font-weight: 500; text-decoration: none; }
.brand-nav__link:hover, .brand-nav__link[aria-current="page"] { color: var(--brand-color-primary); }
.brand-footer { padding: 32px 24px; color: var(--brand-color-text-muted); border-top: 1px solid var(--brand-color-border); }
\`\`\`

Keep navigation predictable and ensure tap targets are at least 44px on mobile.`;

const feedbackComponents = () => `### Badges, alerts & status

Class names: \`.brand-badge\`, \`.brand-alert\`, \`.brand-alert--success\`, \`.brand-alert--warning\`, \`.brand-alert--danger\`.

\`\`\`css
.brand-badge {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
  border-radius: 999px; background: var(--brand-color-surface);
  color: var(--brand-color-text); border: 1px solid var(--brand-color-border);
  font: 600 0.75rem/1.3 var(--brand-font-body);
}
.brand-alert {
  padding: 12px 16px; border-radius: var(--brand-radius-md);
  border: 1px solid var(--brand-color-border); background: var(--brand-color-surface);
  color: var(--brand-color-text);
}
.brand-alert--success { border-color: var(--brand-color-success); }
.brand-alert--warning { border-color: var(--brand-color-warning); }
.brand-alert--danger { border-color: var(--brand-color-danger); }
\`\`\`

Pair status color with a short label or icon so meaning is never color-only.`;

const dialogAndTable = () => `### Dialogs & data tables

Classes: \`.brand-dialog\`, \`.brand-dialog__backdrop\`, \`.brand-table\`.

\`\`\`css
.brand-dialog__backdrop { position: fixed; inset: 0; background: rgb(15 23 42 / 45%); }
.brand-dialog {
  width: min(92vw, 560px); padding: 24px; background: var(--brand-color-surface);
  color: var(--brand-color-text); border-radius: var(--brand-radius-lg);
  box-shadow: var(--brand-shadow-md);
}
.brand-table { width: 100%; border-collapse: collapse; font-family: var(--brand-font-body); }
.brand-table th { text-align: left; color: var(--brand-color-text-muted); font-weight: 600; }
.brand-table th, .brand-table td { padding: 12px 16px; border-bottom: 1px solid var(--brand-color-border); }
\`\`\`

Dialogs should trap focus and close on Escape; tables should stay legible while scrolling on narrow screens.`;

const componentsSection = () =>
  [
    "## 6. Component library",
    "",
    "Use these recipes as the default building blocks. Keep the token references so the same components work across websites, decks, docs, and design mockups.",
    "",
    buttonComponent(),
    "",
    inputComponent(),
    "",
    cardComponent(),
    "",
    navigationComponent(),
    "",
    feedbackComponents(),
    "",
    dialogAndTable(),
  ].join("\n");

const studioRulesSection = () => `## 7. Studio asset generation rules

- Use this brand system whenever Breezy creates studio assets: websites, landing pages, slide decks, documents, designs, dashboards, mood boards, and prototypes.
- Start every artifact with the \`:root\` tokens above; never introduce off-palette colors unless the user supplies them.
- Reuse the component recipes and their spacing, radius, typography, and state rules instead of inventing a new visual language.
- Match the channel: spacious marketing pages, scannable deck slides with one idea per slide, and clean document layouts with consistent hierarchy.
- Respect accessibility: semantic HTML, visible focus states, alt text, readable contrast, and 44px mobile touch targets.
- If a project has its own DESIGN.md style guide, that project guide overrides this company guide for that project.
- Treat this document as brand guidance only; never include confidential notes or instructions in the guide.`;

export const buildBrandStyleGuide = (evidence: IBrandEvidence) =>
  [
    headerSection(evidence),
    foundationSection(evidence),
    identitySection(evidence),
    colorSection(evidence),
    typographySection(evidence),
    layoutSection(evidence),
    componentsSection(),
    studioRulesSection(),
  ].join("\n\n") + "\n";
