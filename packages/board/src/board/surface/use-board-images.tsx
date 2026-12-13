import * as React from "react";
import { prepareImage } from "../canvas/image";
import { imageDimensions } from "../chrome/canvas-overlays";
import { withTimeout } from "../with-timeout";
import type { BoardApi } from "./board-types";
import type { IBoardCloud } from "../app-types";

type IDropPhase = "idle" | "over" | "loading";

type IBoardImagesArgs = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
  readOnly: boolean;
};

type IImageEffectArgs = {
  api: BoardApi;
  readOnly: boolean;
  uploadImage: (file: Blob) => Promise<string | null>;
  setDropPhase: React.Dispatch<React.SetStateAction<IDropPhase>>;
};

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest("[contenteditable], input, textarea"));

const hasFiles = (event: DragEvent) =>
  Array.from(event.dataTransfer?.types ?? []).includes("Files");

const clipboardImageFiles = (event: ClipboardEvent) => {
  const items = Array.from(event.clipboardData?.items ?? []).filter(
    item => item.kind === "file" && item.type.startsWith("image/"),
  );
  return items
    .map(item => item.getAsFile())
    .filter((file): file is File => !!file);
};

const droppedImageFiles = (event: DragEvent) =>
  Array.from(event.dataTransfer?.files ?? []).filter(
    file =>
      file.type === "image/png" ||
      file.type === "image/jpeg" ||
      file.type === "image/gif" ||
      file.type === "image/webp",
  );

const pastePoint = (api: BoardApi) => {
  const frame = document.querySelector<HTMLElement>(".board-frame");
  const rect = frame?.getBoundingClientRect();
  return api.viewport.toCanvas(
    rect ? rect.x + rect.width / 2 : window.innerWidth / 2,
    rect ? rect.y + rect.height / 2 : window.innerHeight / 2,
  );
};

const addPastedImages = async (
  files: File[],
  point: { x: number; y: number },
  api: BoardApi,
  uploadImage: (file: Blob) => Promise<string | null>,
) => {
  const images = await Promise.all(
    files.map(async file => {
      const src = await prepareImage(file);
      if (!src) return null;
      return { file, src, size: await imageDimensions(src) };
    }),
  );
  let index = 0;
  for (const image of images) {
    if (!image) continue;
    const uploaded = await uploadImage(image.file);
    api.addImage(uploaded ?? image.src, image.size.width, image.size.height, {
      x: point.x + index * 26,
      y: point.y + index * 26,
    });
    index += 1;
  }
};

const addDroppedImages = async (
  files: File[],
  point: { x: number; y: number },
  api: BoardApi,
  uploadImage: (file: Blob) => Promise<string | null>,
) => {
  let index = 0;
  for (const file of files) {
    const src = await prepareImage(file);
    if (!src) continue;
    const size = await imageDimensions(src);
    const uploaded = await uploadImage(file);
    api.addImage(uploaded ?? src, size.width, size.height, {
      x: point.x + index * 26,
      y: point.y + index * 26,
    });
    index += 1;
  }
};

const handleDragOver = (
  event: DragEvent,
  setDropPhase: React.Dispatch<React.SetStateAction<IDropPhase>>,
) => {
  if (!hasFiles(event)) return;
  const target = event.target as Element | null;
  if (!target?.closest(".board-frame")) {
    setDropPhase("idle");
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  setDropPhase(phase => (phase === "loading" ? phase : "over"));
};

const handleDragLeave = (
  event: DragEvent,
  setDropPhase: React.Dispatch<React.SetStateAction<IDropPhase>>,
) => {
  if (!hasFiles(event)) return;
  if (!event.relatedTarget) setDropPhase("idle");
};

function useCloudImageUpload(cloud?: IBoardCloud, docId?: string) {
  return React.useCallback(
    async (file: Blob) => {
      if (!cloud?.uploadImage || !docId) return null;
      try {
        return await withTimeout(cloud.uploadImage(docId, file), 20_000);
      } catch {
        return null;
      }
    },
    [cloud, docId],
  );
}

function useClipboardPaste({
  api,
  readOnly,
  uploadImage,
  setDropPhase,
}: IImageEffectArgs) {
  React.useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (readOnly) return;
      if (isEditableTarget(event.target)) return;
      if (api.canPaste()) {
        event.preventDefault();
        api.paste();
        return;
      }
      const files = clipboardImageFiles(event);
      if (!files.length) return;
      event.preventDefault();
      setDropPhase("loading");
      void addPastedImages(files, pastePoint(api), api, uploadImage).finally(
        () => setDropPhase("idle"),
      );
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [api, readOnly, uploadImage, setDropPhase]);
}

function useFileDrop({
  api,
  readOnly,
  uploadImage,
  setDropPhase,
}: IImageEffectArgs) {
  React.useEffect(() => {
    const onDragOver = (event: DragEvent) =>
      handleDragOver(event, setDropPhase);
    const onDragLeave = (event: DragEvent) =>
      handleDragLeave(event, setDropPhase);
    const onDrop = (event: DragEvent) => {
      if (readOnly || !hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = event.target as Element | null;
      if (!target?.closest(".board-frame")) {
        setDropPhase("idle");
        return;
      }
      const files = droppedImageFiles(event);
      if (!files.length) {
        setDropPhase("idle");
        return;
      }
      document.querySelector<HTMLElement>(".board-editor")?.blur();
      const point = api.viewport.toCanvas(event.clientX, event.clientY);
      setDropPhase("loading");
      void addDroppedImages(files, point, api, uploadImage).finally(() =>
        setDropPhase("idle"),
      );
    };
    window.addEventListener("dragenter", onDragOver);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragOver);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [api, readOnly, uploadImage, setDropPhase]);
}

export function useBoardImages({
  api,
  cloud,
  docId,
  readOnly,
}: IBoardImagesArgs) {
  const [dropPhase, setDropPhase] = React.useState<IDropPhase>("idle");
  const uploadImage = useCloudImageUpload(cloud, docId);
  useClipboardPaste({ api, readOnly, uploadImage, setDropPhase });
  useFileDrop({ api, readOnly, uploadImage, setDropPhase });
  return { dropPhase, uploadImage };
}
