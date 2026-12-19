import assert from "node:assert/strict";
import { it } from "vitest";
import { zArtifactKind, zArtifactType } from "../src/contracts";
import { classifyArtifact } from "../src/artifacts/classify";

it("honors an explicit artifact-kind meta tag", () => {
  assert.equal(
    classifyArtifact({
      title: "Q4 review",
      html: '<meta content="deck" name="artifact-kind"><main>Plain</main>',
    }),
    "deck",
  );
  assert.equal(
    classifyArtifact({
      title: "Landing page",
      html: '<meta name="artifact-type" content="design">',
    }),
    "design",
  );
});

it("detects deck frameworks and slide markup", () => {
  assert.equal(
    classifyArtifact({
      title: "Q4 review",
      html: '<div class="reveal"><section class="slides">Hi</section></div>',
    }),
    "deck",
  );
  assert.equal(
    classifyArtifact({
      title: "Pitch",
      entry: "slides.html",
      html: "<main>Hello</main>",
    }),
    "deck",
  );
  assert.equal(
    classifyArtifact({
      title: "Board update",
      html: '<section data-slide="1">One</section>',
    }),
    "deck",
  );
});

it("classifies documents, designs and boards from title or path", () => {
  assert.equal(
    classifyArtifact({ title: "Featureset brief", html: "<main>Hi</main>" }),
    "doc",
  );
  assert.equal(
    classifyArtifact({ title: "Brand design", html: "<main>Hi</main>" }),
    "design",
  );
  assert.equal(
    classifyArtifact({ title: "Mood board", html: "<main>Hi</main>" }),
    "board",
  );
  assert.equal(
    classifyArtifact({ entry: "index.md", html: "<main>Hi</main>" }),
    "doc",
  );
});

it("defaults plain HTML to site and avoids false positives", () => {
  assert.equal(
    classifyArtifact({
      title: "Landing page",
      html: "<main>Reveal the details</main>",
    }),
    "site",
  );
  assert.equal(
    classifyArtifact({
      title: "Ops dashboard",
      html: '<div class="reveal-on-scroll">Hi</div>',
    }),
    "site",
  );
});

it("accepts the new types in contracts and legacy message kinds", () => {
  assert.equal(zArtifactType.parse("deck"), "deck");
  assert.equal(zArtifactType.parse("doc"), "doc");
  assert.equal(zArtifactKind.parse("deck"), "deck");
  assert.equal(zArtifactKind.parse("jam_board"), "jam_board");
});
