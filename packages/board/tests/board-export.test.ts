import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { createSeed } from "../src/board/model";
import {
  captureBoard,
  captureBoardThumbnail,
  createThumbnailFrame,
  fitThumbnailWorld,
  makeThumbnail,
  restoreImageLoading,
  waitForFonts,
} from "../src/board/surface/export/capture";
import { savePdf } from "../src/board/surface/export/pdf";
import type { BoardApi, BoardState } from "../src/board/surface/board-types";

const fakeCanvas = {
  width: 800,
  height: 600,
  toDataURL: vi.fn(() => "data:image/jpeg;base64,test"),
} as unknown as HTMLCanvasElement;

const toCanvas = vi.fn(async () => fakeCanvas);

vi.mock("html-to-image", () => ({
  toCanvas: (...args: unknown[]) => toCanvas(...(args as [])),
}));

vi.mock("../src/board/image-ready", () => ({
  waitForImages: vi.fn(async () => undefined),
}));

const pdfInstances: Array<{
  addImage: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
}> = [];

vi.mock("jspdf", () => ({
  jsPDF: class {
    internal = {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    };
    addImage = vi.fn();
    save = vi.fn();
    constructor() {
      pdfInstances.push(this);
    }
  },
}));

const makeApi = () => ({
  viewport: {
    get: vi.fn(() => ({ x: 1, y: 2, zoom: 1 })),
    setViewport: vi.fn(),
  },
  fitAll: vi.fn(),
});

const state = (): BoardState => {
  const seed = createSeed();
  return { ...seed, doc: seed.doc } as BoardState;
};

const setupFrame = (width = 800, height = 600) => {
  document.body.innerHTML = "";
  const root = document.createElement("div");
  root.className = "board-root";
  root.dataset.theme = "dark";
  const frame = document.createElement("div");
  frame.className = "board-frame";
  Object.defineProperty(frame, "clientWidth", { value: width });
  Object.defineProperty(frame, "clientHeight", { value: height });
  const world = document.createElement("div");
  world.className = "board-world";
  const image = document.createElement("img");
  frame.append(world, image);
  root.append(frame);
  document.body.append(root);
  return frame;
};

beforeEach(() => {
  toCanvas.mockReset();
  toCanvas.mockResolvedValue(fakeCanvas);
  pdfInstances.length = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("board export capture", () => {
  it("restores image loading and waits for fonts", async () => {
    const images = [document.createElement("img")];
    images[0].loading = "lazy";
    restoreImageLoading(images, []);
    assert.equal(images[0].loading, "eager");
    images[0].loading = "lazy";
    restoreImageLoading(images, ["lazy"]);
    assert.equal(images[0].loading, "lazy");
    await waitForFonts();
  });

  it("captures a board frame and restores the viewport", async () => {
    setupFrame();
    const api = makeApi();
    const result = await captureBoard(api as unknown as BoardApi);
    assert.equal(result, fakeCanvas);
    assert.equal(api.fitAll.mock.calls.length, 1);
    assert.equal(api.viewport.setViewport.mock.calls.length, 1);
  });

  it("throws without a frame and skips fitting when requested", async () => {
    const api = makeApi();
    await assert.rejects(
      () => captureBoard(api as unknown as BoardApi),
      /Board frame not found/,
    );
    setupFrame();
    await captureBoard(api as unknown as BoardApi, false);
    assert.equal(api.fitAll.mock.calls.length, 0);
    assert.equal(api.viewport.setViewport.mock.calls.length, 0);
  });

  it("frames thumbnail worlds only when present", () => {
    const clone = document.createElement("div");
    fitThumbnailWorld(clone, { x: 0, y: 0, width: 100, height: 100 }, 200, 200);
    const world = document.createElement("div");
    world.className = "board-world";
    clone.append(world);
    fitThumbnailWorld(clone, { x: 0, y: 0, width: 100, height: 100 }, 200, 200);
    assert.equal(world.style.position, "absolute");
    assert.ok(world.style.getPropertyValue("--canvas-zoom"));
  });

  it("clones a thumbnail frame with theme and sizes", () => {
    const frame = setupFrame();
    const thumbnail = createThumbnailFrame(
      frame,
      { x: 0, y: 0, width: 100, height: 100 },
      640,
      400,
    );
    assert.equal(thumbnail.shell.dataset.theme, "dark");
    assert.equal(thumbnail.shell.style.width, "640px");
    assert.equal(thumbnail.images.length, 1);
    assert.equal(thumbnail.images[0].loading, "eager");
  });

  it("captures thumbnail frames and falls back on errors", async () => {
    setupFrame();
    const api = makeApi();
    const thumb = await captureBoardThumbnail(
      api as unknown as BoardApi,
      state(),
    );
    assert.equal(thumb, fakeCanvas);
    assert.equal(toCanvas.mock.calls.length, 1);
    toCanvas.mockRejectedValueOnce(new Error("capture failed"));
    const fallback = await captureBoardThumbnail(
      api as unknown as BoardApi,
      state(),
    );
    assert.equal(fallback, fakeCanvas);
    assert.equal(toCanvas.mock.calls.length, 3);
  });

  it("falls back for missing frame, bounds, and size", async () => {
    const api = makeApi();
    await assert.rejects(() =>
      captureBoardThumbnail(api as unknown as BoardApi, state()),
    );
    setupFrame(0, 0);
    await captureBoardThumbnail(api as unknown as BoardApi, state());
    setupFrame();
    const empty = state();
    empty.doc = { ...empty.doc, order: [] };
    await captureBoardThumbnail(api as unknown as BoardApi, empty);
    assert.ok(toCanvas.mock.calls.length >= 2);
  });

  it("builds webp thumbnails and handles missing canvas contexts", async () => {
    setupFrame();
    const api = makeApi();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      callback => callback(new Blob(["thumb"], { type: "image/webp" })),
    );
    const blob = await makeThumbnail(api as unknown as BoardApi, state());
    assert.equal(blob?.type, "image/webp");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const missing = await makeThumbnail(api as unknown as BoardApi, state());
    assert.equal(missing, null);
  });

  it("saves a canvas as PDF", async () => {
    await savePdf(fakeCanvas, "my-board");
    assert.equal(pdfInstances.length, 1);
    assert.equal(pdfInstances[0].addImage.mock.calls.length, 1);
    assert.deepEqual(pdfInstances[0].save.mock.calls[0], ["my-board.pdf"]);
  });
});
