import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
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
          {
            id: "c1",
            body: "Make hero bigger",
            parentId: null,
            versionId: "v1",
            anchor: { x: 25, y: 50, text: "Hero text", selector: "#hero p" },
          },
        ],
      },
    ]);
    assert.match(text!, /publish_artifact/);
    assert.match(text!, /Make hero bigger/);
    assert.match(text!, /"x":25/);
    assert.match(text!, /Hero text/);
    assert.match(text!, /#hero p/);
    assert.match(text!, /Answer questions without making changes/);
  });
});

const previewScript = () => {
  const script = injectPreviewBridge("").match(
    /<script[^>]*>([\s\S]*)<\/script>/,
  )?.[1];
  assert.ok(script);
  return script;
};

const targetRequest = (privateField = false) => {
  const parent = {};
  const window = Object.assign(new EventTarget(), {
    parent,
    innerWidth: 400,
    innerHeight: 600,
    requestAnimationFrame: () => 1,
  });
  const hero = {
    id: "hero",
    innerText: "Shared  channels\nfor AI agents",
    querySelector: () => null,
  };
  const hit = {
    matches: () => false,
    closest: (selector: string) =>
      selector.includes("input") ? privateField : hero,
  };
  const document = Object.assign(new EventTarget(), {
    elementFromPoint: (x: number, y: number) =>
      x === 100 && y === 300 ? hit : null,
  });
  runInNewContext(previewScript(), {
    window,
    document,
    CSS: { escape: String },
  });
  return (origin: string, source = parent) => {
    const replies: unknown[] = [];
    const port = {
      postMessage: (value: unknown) =>
        replies.push(JSON.parse(JSON.stringify(value))),
      close: () => {},
    };
    window.dispatchEvent(
      Object.assign(new Event("message"), {
        source,
        origin,
        ports: [port],
        data: { type: "shell-preview:target", x: 25, y: 50 },
      }),
    );
    return replies;
  };
};

describe("preview comment targets", () => {
  it("reports the enclosing paragraph at a viewport point only to the Studio parent", () => {
    const request = targetRequest();
    const origin = "https://breezy.zsx.app";
    assert.deepEqual(request("https://other.example"), []);
    assert.deepEqual(request(origin, {}), []);
    assert.deepEqual(request(origin), [
      { text: "Shared channels for AI agents", selector: "#hero" },
    ]);
    assert.deepEqual(targetRequest(true)(origin), [{}]);
  });
});

const bar = (position: string, top: number, bottom: number, width = 360) => ({
  position,
  top,
  getBoundingClientRect: () => ({ width, bottom }),
});

describe("preview header measurements", () => {
  it("reports stacked top bars and ignores static content, backgrounds and narrow tools", () => {
    const layers = [
      bar("fixed", 0, 24),
      bar("sticky", 24, 75),
      bar("static", 0, 190),
      bar("fixed", 0, 170, 40),
      bar("fixed", 0, 600),
    ];
    const document = Object.assign(new EventTarget(), {
      documentElement: { scrollHeight: 1800, scrollWidth: 360 },
      elementsFromPoint: (_x: number, y: number) =>
        layers.filter(
          item => item.top <= y && item.getBoundingClientRect().bottom > y,
        ),
    });
    const insets: number[] = [];
    let paint!: () => void;
    const window = Object.assign(new EventTarget(), {
      parent: {
        postMessage: ({ topInset }: { topInset: number }) =>
          insets.push(topInset),
      },
      scrollY: 0,
      innerWidth: 360,
      innerHeight: 600,
      getComputedStyle: (element: unknown) => element,
      requestAnimationFrame: (callback: () => void) => {
        paint = callback;
        return 1;
      },
    });
    runInNewContext(previewScript(), { window, document });
    paint();
    window.scrollY = 250;
    window.dispatchEvent(new Event("scroll"));
    paint();
    layers.splice(0, 2);
    window.dispatchEvent(new Event("resize"));
    paint();
    assert.deepEqual(insets, [0, 75, 0]);
  });
});

describe("preview canvas dismissal", () => {
  it("consumes clicks only while the parent has comments open", () => {
    const messages: unknown[] = [];
    const parent = { postMessage: (data: unknown) => messages.push(data) };
    const frame = Object.assign(new EventTarget(), {
      parent,
      requestAnimationFrame: () => 1,
    });
    runInNewContext(previewScript(), {
      window: frame,
      document: new EventTarget(),
    });
    const toggle = (source: object, active: boolean) => {
      frame.dispatchEvent(
        Object.assign(new Event("message"), {
          source,
          data: { type: "shell-preview:comments", active },
        }),
      );
    };
    const click = () =>
      frame.dispatchEvent(new Event("click", { cancelable: true }));
    toggle({}, true);
    assert.equal(click(), true);
    toggle(parent, true);
    assert.equal(frame.dispatchEvent(new Event("scroll")), true);
    assert.equal(click(), false);
    assert.deepEqual(messages, ["shell-preview:dismiss-comments"]);
    toggle(parent, false);
    assert.equal(click(), true);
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
