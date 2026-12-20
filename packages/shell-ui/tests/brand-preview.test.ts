import assert from "node:assert/strict";
import { it } from "vitest";
import {
  brandPreview,
  brandStylesheet,
} from "../src/shell/engine/brand-preview";

const content = `# Juniper brand guidelines & component library
> Website headline: Start a garden
- **Voice:** Use short verbs.
\`\`\`css
:root {
  --brand-color-primary: #007358;
  --brand-color-on-primary: #ffffff;
  --brand-color-background: #faf8f0;
  --brand-color-text: #282319;
  --brand-font-heading: Outfit, system-ui;
  --brand-heading-weight: 800;
  --brand-radius-md: 22px;
}
\`\`\`
\`\`\`html
<p>Sample markup</p>
\`\`\`
\`\`\`css
.brand-btn { background: var(--brand-color-primary); }
\`\`\``;

it("previews the same tokens and copy the owner is editing", () => {
  const kit = brandPreview(content);
  assert.ok(kit);
  assert.equal(kit.brand, "Juniper");
  assert.equal(kit.primary, "#007358");
  assert.equal(kit.headline, "Start a garden");
  assert.equal(kit.heading, "Outfit, system-ui");
  assert.equal(kit.weight, 800);
  assert.equal(kit.radius, "22px");
  assert.equal(kit.voice, "Use short verbs.");
  assert.equal(brandPreview(content.replace("22px", "4px"))?.radius, "4px");
});

it("keeps arbitrary CSS out of previews and offers a CSS-only export", () => {
  assert.equal(brandPreview("## Plain guide"), null);
  assert.equal(brandPreview(content.replace("#007358", "url(example)")), null);
  assert.equal(
    brandPreview(content.replace("Outfit", "url(example)"))?.heading,
    undefined,
  );
  const css = brandStylesheet(content);
  assert.match(css, /^:root/);
  assert.match(css, /\.brand-btn/);
  assert.doesNotMatch(css, /Sample markup|Juniper/);
});
