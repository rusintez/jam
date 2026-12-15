import * as React from "react";
import { downloadUrl, fileSlug } from "../../download";
import { createSingleFlight } from "../../single-flight";
import { withTimeout } from "../../with-timeout";
import { captureBoard, makeThumbnail } from "./capture";
import { savePdf } from "./pdf";
import type {
  IExportActionsArgs,
  IExportArgs,
  IThumbnailQueueArgs,
} from "./types";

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
