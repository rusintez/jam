import { waitForImages } from "../../image-ready";
import { boundsOf } from "../../model";
import { thumbnailFit } from "../../thumbnail-fit";
import { withTimeout } from "../../with-timeout";
import type { BoardApi, BoardState } from "../board-types";
import type { IThumbnailFrame } from "./types";

export const restoreImageLoading = (
  images: HTMLImageElement[],
  previous: HTMLImageElement["loading"][],
) => {
  images.forEach((image, index) => {
    image.loading = previous[index] ?? "eager";
  });
};

export const waitForFonts = async () => {
  await withTimeout(document.fonts?.ready ?? Promise.resolve(), 1_500).catch(
    () => undefined,
  );
};

export const captureBoard = async (api: BoardApi, fit = true) => {
  const { toCanvas } = await import("html-to-image");
  const frame = document.querySelector<HTMLElement>(".board-frame");
  if (!frame) throw new Error("Board frame not found");
  const saved = api.viewport.get();
  frame.classList.add("board-exporting");
  if (fit) api.fitAll();
  await new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  let images: HTMLImageElement[] = [];
  let previousLoading: HTMLImageElement["loading"][] = [];
  try {
    await waitForFonts();
    images = [...frame.querySelectorAll<HTMLImageElement>("img")];
    previousLoading = images.map(image => image.loading);
    images.forEach(image => {
      image.loading = "eager";
    });
    await waitForImages(images);
    return await toCanvas(frame, { pixelRatio: 2, cacheBust: true });
  } finally {
    restoreImageLoading(images, previousLoading);
    frame.classList.remove("board-exporting");
    if (fit) api.viewport.setViewport(saved, { reason: "imperative" });
  }
};

export const fitThumbnailWorld = (
  clone: HTMLElement,
  bounds: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
) => {
  const world = clone.querySelector<HTMLElement>(".board-world");
  if (!world) return;
  const { zoom, x, y } = thumbnailFit(bounds, width, height);
  Object.assign(world.style, {
    position: "absolute",
    left: "0",
    top: "0",
    pointerEvents: "none",
    transformOrigin: "0 0",
    transform: `translate(${x}px,${y}px) scale(${zoom})`,
  });
  world.style.setProperty("--canvas-zoom", String(zoom));
  world.style.setProperty("--board-inv", String(1 / zoom));
};

export const createThumbnailFrame = (
  frame: HTMLElement,
  bounds: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
): IThumbnailFrame => {
  const clone = frame.cloneNode(true) as HTMLElement;
  const shell = document.createElement("div");
  const root = document.querySelector<HTMLElement>(".board-root");
  shell.className = "board-root";
  shell.dataset.theme = root?.dataset.theme ?? "light";
  shell.setAttribute("aria-hidden", "true");
  shell.setAttribute("inert", "");
  Object.assign(shell.style, {
    position: "fixed",
    left: "-10000px",
    right: "auto",
    top: "0",
    bottom: "auto",
    width: `${width}px`,
    height: `${height}px`,
    overflow: "hidden",
    pointerEvents: "none",
  });
  clone.classList.add("board-exporting");
  Object.assign(clone.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    pointerEvents: "none",
  });
  shell.append(clone);
  const images = [...clone.querySelectorAll<HTMLImageElement>("img")];
  images.forEach(image => {
    image.loading = "eager";
  });
  fitThumbnailWorld(clone, bounds, width, height);
  return { shell, clone, images };
};

export const captureBoardThumbnail = async (
  api: BoardApi,
  state: BoardState,
) => {
  const { toCanvas } = await import("html-to-image");
  const frame = document.querySelector<HTMLElement>(".board-frame");
  const bounds = boundsOf(state.doc.order, state.doc, state.positions);
  if (!frame || !bounds) return captureBoard(api, false);
  const width = frame.clientWidth;
  const height = frame.clientHeight;
  if (!width || !height) return captureBoard(api, false);
  const { shell, clone, images } = createThumbnailFrame(
    frame,
    bounds,
    width,
    height,
  );
  document.body.append(shell);
  try {
    await waitForFonts();
    await waitForImages(images);
    return await toCanvas(clone, { pixelRatio: 2, cacheBust: true });
  } catch {
    return captureBoard(api, false);
  } finally {
    shell.remove();
  }
};

export const makeThumbnail = async (api: BoardApi, state: BoardState) => {
  const canvas = await captureBoardThumbnail(api, state);
  const out = document.createElement("canvas");
  out.width = 640;
  out.height = 400;
  const context = out.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#f6f4ee";
  context.fillRect(0, 0, out.width, out.height);
  const scale = Math.min(out.width / canvas.width, out.height / canvas.height);
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  context.drawImage(
    canvas,
    (out.width - width) / 2,
    (out.height - height) / 2,
    width,
    height,
  );
  return new Promise<Blob | null>(resolve =>
    out.toBlob(resolve, "image/webp", 0.8),
  );
};
