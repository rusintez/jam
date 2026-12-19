import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  artifactPreviewUrl,
  isPreviewOriginRequest,
  previewOrigin,
} from "../src/artifacts/config";
import { renderArtifactCommentsPrompt } from "../src/artifacts/comments";
import { injectPreviewBridge } from "../src/artifacts/preview-bridge";
import type { Env } from "../src/env";

const env = {
  PREVIEW_ORIGIN: "https://preview.example/",
} as Env;

describe("artifact preview config", () => {
  it("builds isolated preview URLs", () => {
    assert.equal(previewOrigin(env), "https://preview.example");
    assert.equal(
      artifactPreviewUrl(env, "art1", "ver1", "index.html"),
      "https://preview.example/p/art1/ver1/index.html",
    );
  });

  it("recognizes preview host requests", () => {
    const request = new Request("https://preview.example/p/a/v/index.html");
    assert.equal(isPreviewOriginRequest(request, env), true);
    const other = new Request("https://breezy.zsx.app/");
    assert.equal(isPreviewOriginRequest(other, env), false);
  });
});

describe("artifact comments prompt", () => {
  it("omits prompt without comments and renders anchors", () => {
    assert.equal(renderArtifactCommentsPrompt([]), undefined);
    const text = renderArtifactCommentsPrompt([
      {
        artifactId: "a1",
        artifactTitle: "Site",
        kind: "site",
        comments: [
          { id: "c1", body: "Make hero bigger", anchorX: 25, anchorY: 50 },
        ],
      },
    ]);
    assert.match(text!, /publish_artifact/);
    assert.match(text!, /Make hero bigger/);
    assert.match(text!, /25%/);
  });
});

describe("preview bridge injection", () => {
  it("injects the scroll bridge before the closing body tag", () => {
    const html = injectPreviewBridge("<html><body><h1>Hi</h1></body></html>");
    assert.match(html, /data-shell-preview-bridge/);
    assert.match(html, /shell-preview:metrics/);
    assert.ok(
      html.indexOf("data-shell-preview-bridge") < html.indexOf("</body>"),
    );
  });

  it("appends when no body tag exists and is idempotent", () => {
    const appended = injectPreviewBridge("<div>fragment</div>");
    assert.match(appended, /data-shell-preview-bridge/);
    assert.equal(injectPreviewBridge(appended), appended);
    assert.equal(
      injectPreviewBridge(injectPreviewBridge("<body></body>")),
      injectPreviewBridge("<body></body>"),
    );
  });
});
