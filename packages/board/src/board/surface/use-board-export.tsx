import * as React from "react";
import type { IBoardCloud } from "../app-types";
import { downloadUrl, fileSlug } from "../download";
import { waitForImages } from "../image-ready";
import { boundsOf } from "../model";
import { createSingleFlight } from "../single-flight";
import { thumbnailFit } from "../thumbnail-fit";
import { withTimeout } from "../with-timeout";
import type { BoardApi, BoardState } from "./board-types";

type IExportArgs = {
  api: BoardApi;
  state: BoardState;
  cloud?: IBoardCloud;
  docId?: string;
  readOnly: boolean;
};

type IExportActionsArgs = {
  title: string;
  captureBoard: () => Promise<HTMLCanvasElement>;
  setExporting: React.Dispatch<React.SetStateAction<boolean>>;
  setExportError: React.Dispatch<React.SetStateAction<string>>;
};

type IThumbnailQueueArgs = {
  cloud?: IBoardCloud;
  docId?: string;
  readOnly: boolean;
  hasObjects: boolean;
  makeThumbnail: () => Promise<Blob | null>;
  disposed: React.RefObject<boolean>;
};

type IThumbnailFrame = {
  shell: HTMLDivElement;
  clone: HTMLElement;
  images: HTMLImageElement[];
};

const restoreImageLoading = (
  images: HTMLImageElement[],
  previous: HTMLImageElement["loading"][],
) => {
  images.forEach((image, index) => {
    image.loading = previous[index] ?? "eager";
  });
};

const waitForFonts = async () => {
  await withTimeout(document.fonts?.ready ?? Promise.resolve(), 1_500).catch(
    () => undefined,
  );
};

const captureBoard = async (api: BoardApi, fit = true) => {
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

const fitThumbnailWorld = (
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

const createThumbnailFrame = (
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

const captureBoardThumbnail = async (api: BoardApi, state: BoardState) => {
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

const makeThumbnail = async (api: BoardApi, state: BoardState) => {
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

const savePdf = async (canvas: HTMLCanvasElement, name: string) => {
  const { jsPDF } = await import("jspdf");
  const data = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF({
    orientation: canvas.width >= canvas.height ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const scale = Math.min(
    (pageWidth - margin * 2) / canvas.width,
    (pageHeight - margin * 2) / canvas.height,
  );
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  pdf.addImage(
    data,
    "JPEG",
    (pageWidth - width) / 2,
    (pageHeight - height) / 2,
    width,
    height,
  );
  pdf.save(`${name}.pdf`);
};

function useExportFeedback() {
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState("");
  React.useEffect(() => {
    if (!exportError) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setExportError("");
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => setExportError(""), 8_000);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [exportError]);
  return { exporting, exportError, setExporting, setExportError };
}

function useExportActions({
  title,
  captureBoard: capture,
  setExporting,
  setExportError,
}: IExportActionsArgs) {
  const exportFlight = React.useRef(createSingleFlight());
  const exportPng = () =>
    exportFlight.current.run(async () => {
      setExporting(true);
      setExportError("");
      try {
        const canvas = await capture();
        downloadUrl(canvas.toDataURL("image/png"), `${fileSlug(title)}.png`);
      } catch {
        setExportError("Could not export this board as PNG.");
      } finally {
        setExporting(false);
      }
    });
  const exportPdf = () =>
    exportFlight.current.run(async () => {
      setExporting(true);
      setExportError("");
      try {
        await savePdf(await capture(), fileSlug(title));
      } catch {
        setExportError("Could not export this board as PDF.");
      } finally {
        setExporting(false);
      }
    });
  return { exportPng, exportPdf };
}

function useThumbnailQueue({
  cloud,
  docId,
  readOnly,
  hasObjects,
  makeThumbnail: captureThumbnail,
  disposed,
}: IThumbnailQueueArgs) {
  const lastThumbnailHash = React.useRef("");
  const thumbnailTimer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (thumbnailTimer.current) window.clearTimeout(thumbnailTimer.current);
    },
    [],
  );
  const queueThumbnail = (serialized: string) => {
    if (
      !cloud?.uploadThumbnail ||
      !docId ||
      readOnly ||
      !hasObjects ||
      serialized === lastThumbnailHash.current
    ) {
      return;
    }
    if (thumbnailTimer.current) window.clearTimeout(thumbnailTimer.current);
    thumbnailTimer.current = window.setTimeout(() => {
      void (async () => {
        try {
          const blob = await captureThumbnail();
          if (!blob || disposed.current) return;
          if (cloud.uploadThumbnail) {
            await withTimeout(cloud.uploadThumbnail(docId, blob), 20_000);
          }
          lastThumbnailHash.current = serialized;
        } catch {
          // A missing preview should not affect saving.
        }
      })();
    }, 4000);
  };
  return queueThumbnail;
}

export function useBoardExport({
  api,
  state,
  cloud,
  docId,
  readOnly,
}: IExportArgs) {
  const disposed = React.useRef(false);
  React.useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
    };
  }, []);
  const feedback = useExportFeedback();
  const actions = useExportActions({
    title: state.doc.title,
    captureBoard: () => captureBoard(api),
    setExporting: feedback.setExporting,
    setExportError: feedback.setExportError,
  });
  const queueThumbnail = useThumbnailQueue({
    cloud,
    docId,
    readOnly,
    hasObjects: state.doc.order.length > 0,
    makeThumbnail: () => makeThumbnail(api, state),
    disposed,
  });
  return {
    exporting: feedback.exporting,
    exportError: feedback.exportError,
    setExportError: feedback.setExportError,
    exportPng: actions.exportPng,
    exportPdf: actions.exportPdf,
    queueThumbnail,
  };
}
