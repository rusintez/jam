const buttonComponent = () => `### Buttons

Class names: \`.brand-btn\`, \`.brand-btn--primary\`, \`.brand-btn--secondary\`, \`.brand-btn--ghost\`, \`.brand-btn--sm\`.

\`\`\`css
.brand-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 var(--brand-button-padding); border: 1px solid transparent;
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

export const componentsSection = () =>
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
    studioPatterns(),
  ].join("\n");

const studioPatterns = () => `### Studio patterns

Copy the token block and matching CSS into your artifact stylesheet. Replace sample copy and destinations with approved content.

\`\`\`css
.brand-feature {
  display: grid; align-content: center; justify-items: start; gap: var(--brand-space-4);
  background: var(--brand-color-background); color: var(--brand-color-text);
  font-family: var(--brand-font-body); padding: clamp(var(--brand-space-4), 6vw, var(--brand-space-8));
}
.brand-feature h1 { margin: 0; max-width: 22ch; text-wrap: balance; }
.brand-feature p { margin: 0; max-width: 60ch; }
.brand-feature--cover { aspect-ratio: 16 / 9; border-inline-start: var(--brand-space-2) solid var(--brand-color-primary); }
.brand-feature .brand-btn { text-decoration: none; }
\`\`\`

#### Landing page hero
\`\`\`html
<section class="brand-feature">
  <span class="brand-badge">New release</span>
  <h1>A faster way to review projects</h1>
  <p>See feedback, owners and deadlines in one place.</p>
  <a class="brand-btn brand-btn--primary" href="#details">Explore the release</a>
</section>
\`\`\`

#### Slide cover
\`\`\`html
<section class="brand-feature brand-feature--cover">
  <span class="brand-badge">Project update</span>
  <h1>What changed this quarter</h1>
  <p>Results, open questions and decisions ahead</p>
</section>
\`\`\`

#### Document callout
\`\`\`html
<aside class="brand-card" id="details">
  <h2 class="brand-card__title">Next steps</h2>
  <p class="brand-card__body">Confirm the owner and review date.</p>
</aside>
\`\`\``;
