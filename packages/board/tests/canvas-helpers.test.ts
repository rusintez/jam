import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import {
  normalizeCodeBlocks,
  syncCodeGutters,
} from "../src/board/canvas/code-dom";
import { escapeAttribute, prepareImage } from "../src/board/canvas/image";

afterEach(() => {
  delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
});

describe("canvas code DOM helpers", () => {
  it("creates, updates, and reuses display gutters", () => {
    const root = document.createElement("div");
    root.innerHTML = "<pre><code>a\nb</code></pre><pre>plain</pre>";
    syncCodeGutters(root);
    const pre = root.querySelector("pre")!;
    assert.equal(pre.querySelector(".board-code-lines")?.textContent, "1\n2");
    syncCodeGutters(root);
    assert.equal(pre.querySelectorAll(".board-code-lines").length, 1);
    pre.querySelector("code")!.textContent = "a\nb\nc";
    syncCodeGutters(root);
    assert.equal(
      pre.querySelector(".board-code-lines")?.textContent,
      "1\n2\n3",
    );
  });

  it("creates editable gutters", () => {
    const root = document.createElement("div");
    root.innerHTML = "<pre><code>one</code></pre>";
    syncCodeGutters(root, true);
    const gutter = root.querySelector(".board-code-lines--edit")!;
    assert.equal(gutter.getAttribute("contenteditable"), "false");
    assert.equal(gutter.textContent, "1");
  });

  it("merges duplicate code blocks", () => {
    const root = document.createElement("div");
    root.innerHTML = "<pre><code>a</code><code>b</code></pre>";
    normalizeCodeBlocks(root);
    assert.equal(root.querySelectorAll("pre code").length, 1);
    assert.equal(root.querySelector("code")?.textContent, "a\nb");
  });
});

describe("canvas image preparation", () => {
  it("rejects non-images, svg, and oversized files", async () => {
    assert.equal(
      await prepareImage(new File(["x"], "x.txt", { type: "text/plain" })),
      null,
    );
    assert.equal(
      await prepareImage(new File(["x"], "x.svg", { type: "image/svg+xml" })),
      null,
    );
    const huge = new File(["x"], "huge.png", { type: "image/png" });
    Object.defineProperty(huge, "size", { value: 16 * 1024 * 1024 });
    assert.equal(await prepareImage(huge), null);
  });

  it("returns data URLs for small images", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "small.png", {
      type: "image/png",
    });
    const data = await prepareImage(file);
    assert.match(data ?? "", /^data:image\/png/);
  });

  it("compresses large images when a bitmap can be decoded", async () => {
    Object.defineProperty(globalThis, "createImageBitmap", {
      configurable: true,
      value: async () => ({
        width: 2_000,
        height: 1_000,
        close: () => undefined,
      }),
    });
    const context = { drawImage: () => undefined };
    const getContext = HTMLCanvasElement.prototype.getContext;
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = (() => context) as never;
    HTMLCanvasElement.prototype.toDataURL = (() =>
      "data:image/jpeg;base64,ok") as never;
    try {
      const file = new File(["x".repeat(800_000)], "large.png", {
        type: "image/png",
      });
      assert.equal(await prepareImage(file), "data:image/jpeg;base64,ok");
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toDataURL = toDataURL;
    }
  });
});

describe("image failure and escaping", () => {
  it("escapes HTML attributes", () => {
    assert.equal(escapeAttribute('a&"<'), "a&amp;&quot;&lt;");
  });

  it("rejects when the file reader fails", async () => {
    const Original = globalThis.FileReader;
    class FailingReader {
      error = new Error("read failed");
      addEventListener(type: string, callback: () => void) {
        if (type === "error") queueMicrotask(callback);
      }
      readAsDataURL() {}
    }
    Object.defineProperty(globalThis, "FileReader", {
      configurable: true,
      value: FailingReader,
    });
    try {
      await assert.rejects(
        prepareImage(new File(["x"], "x.png", { type: "image/png" })),
      );
    } finally {
      Object.defineProperty(globalThis, "FileReader", {
        configurable: true,
        value: Original,
      });
    }
  });
});

describe("canvas image failure branches", () => {
  afterEach(() => {
    delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
  });

  it("falls back to the source when the canvas context is unavailable", async () => {
    Object.defineProperty(globalThis, "createImageBitmap", {
      configurable: true,
      value: async () => ({
        width: 2_000,
        height: 1_000,
        close: () => undefined,
      }),
    });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = () => null;
    const file = new File([new Uint8Array(1_000_000)], "big.gif", {
      type: "image/gif",
    });
    const data = await prepareImage(file);
    assert.match(data ?? "", /^data:image\/gif/);
    HTMLCanvasElement.prototype.getContext = original;
  });

  it("falls back when bitmap decoding throws", async () => {
    Object.defineProperty(globalThis, "createImageBitmap", {
      configurable: true,
      value: async () => {
        throw new Error("decode");
      },
    });
    const file = new File([new Uint8Array(1_000_000)], "big.gif", {
      type: "image/gif",
    });
    assert.match((await prepareImage(file)) ?? "", /^data:image\/gif/);
  });
});

describe("code DOM normalization edge", () => {
  it("leaves a single code block alone", () => {
    const root = document.createElement("div");
    root.innerHTML = "<pre><code>only</code></pre>";
    normalizeCodeBlocks(root);
    assert.equal(root.querySelectorAll("pre code").length, 1);
    assert.equal(root.querySelector("code")?.textContent, "only");
  });
});
