/* oxlint-disable no-unused-vars */
import * as React from "react";
import { ObjectView } from "../canvas/object-view";
import { DIAMOND_PATH } from "../canvas/object-content";
import { ZoomBar } from "../chrome/zoom-bar";
import { Toolbar } from "../chrome/toolbar";
import { Autosave } from "../chrome/autosave";
import { ImageSearchDialog } from "../chrome/image-search";
import { DocumentStatus } from "../chrome/document-status";
import {
  ConnectDropMenu,
  ConnectorMenu,
  ConnectorPathEditor,
  GapGuides,
  ObjectContextMenu,
  PathSnapGuide,
} from "../connectors/menus";
import {
  AdaptiveGrid,
  AlignmentGuides,
  imageDimensions,
} from "../chrome/canvas-overlays";
import { SelectionView } from "../selection/selection-view";
import { ShareDialog } from "../share/share-dialog";
import { CommandPalette } from "../menus/command-palette";
import { prepareImage } from "../canvas/image";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  BoardRole,
  BoardUser,
  IBoardCloud,
  IBoardCursor,
  IBoardPresenceUser,
  IBoardSubscription,
} from "../app-types";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "../board";
import { BoardConnector, BoardFrame, BoardLasso, BoardWorld } from "../parts";
import {
  boundsOf,
  gridWorldSpacing,
  connectorStyle,
  EDGE_COLORS,
  type BoardStateDoc,
} from "../model";
import { createSingleFlight } from "../single-flight";
import { downloadUrl, fileSlug } from "../download";
import { waitForImages } from "../image-ready";
import { AgentErrorBoundary } from "../agent-boundary";
import { withTimeout } from "../with-timeout";
import { shouldSkipCloudSave } from "../save-guard";
import { mergeSnapshots } from "../merge";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../pending-save";
import { thumbnailFit } from "../thumbnail-fit";
import {
  CommentPins,
  CommentsPane,
  CommentThreadPopover,
  NewCommentPopover,
  useComments,
} from "../comments";
import { AgentPanel } from "../agent-panel";
import type { IAgentAction } from "@uikit/protocol";
import { VersionPanel } from "../versions";
import "../board.css";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

/* Moved legacy board surface; split the render loop in a follow-up. */
/* oxlint-disable complexity, max-lines-per-function */
const timestamp = () => Date.now();

const restoreImageLoading = (
  images: HTMLImageElement[],
  previous: HTMLImageElement["loading"][],
) => {
  images.forEach((image, index) => {
    image.loading = previous[index] ?? "eager";
  });
};

export function BoardSurface({
  state,
  api,
  docId,
  cloud,
  role,
  user,
}: {
  state: BoardState;
  api: BoardApi;
  docId?: string;
  cloud?: IBoardCloud;
  role: BoardRole;
  user?: BoardUser | null;
}) {
  const [chromeHidden, setChromeHidden] = React.useState(false);
  const readOnly = role === "viewer";
  const [shareOpen, setShareOpen] = React.useState(false);
  const [cloudStatus, setCloudStatus] = React.useState<
    "idle" | "loading" | "ready" | "saving" | "error"
  >(cloud && docId ? "loading" : "idle");
  const [cloudLoaded, setCloudLoaded] = React.useState(!cloud || !docId);
  const [cloudAttempt, setCloudAttempt] = React.useState(0);
  const [cloudConflict, setCloudConflict] = React.useState(false);
  const cloudRev = React.useRef(0);
  const conflictRef = React.useRef(false);
  const conflictAttempts = React.useRef(0);
  const retryTimer = React.useRef<number | null>(null);
  const retryDelay = React.useRef(2_000);
  const retrySaveRef = React.useRef<() => void>(() => {});
  const [presence, setPresence] = React.useState<IBoardPresenceUser[]>([]);
  const [cursors, setCursors] = React.useState<Record<string, IBoardCursor>>(
    {},
  );
  const [contextMenu, setContextMenu] = React.useState<{
    x: number;
    y: number;
  } | null>(null);
  const [imageSearchOpen, setImageSearchOpen] = React.useState(false);
  const [imageSearchMode, setImageSearchMode] = React.useState<
    "image" | "icon"
  >("image");
  const [imageSearchFocus, setImageSearchFocus] =
    React.useState<HTMLElement | null>(null);
  const openImageSearch = (mode: "image" | "icon") => {
    setImageSearchFocus(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    setImageSearchMode(mode);
    setImageSearchOpen(true);
  };
  const [commentMode, setCommentMode] = React.useState(false);
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState("");
  const [agentAttempt, setAgentAttempt] = React.useState(0);
  const exportFlight = React.useRef(createSingleFlight());
  const [agentOpen, setAgentOpen] = React.useState(false);
  const [activeCommentId, setActiveCommentId] = React.useState<string | null>(
    null,
  );
  const [commentDraft, setCommentDraft] = React.useState<{
    x: number;
    y: number;
    objectId?: string;
    offsetX?: number;
    offsetY?: number;
  } | null>(null);
  const canComment = Boolean(docId && user);
  const comments = useComments(docId, canComment);
  const refreshComments = comments.refresh;
  const placedComments = comments.threads.map(thread => {
    if (!thread.objectId) return thread;
    const position = state.positions[thread.objectId];
    if (!position || thread.offsetX === null || thread.offsetY === null) {
      return thread;
    }
    return {
      ...thread,
      x: position.x + thread.offsetX,
      y: position.y + thread.offsetY,
    };
  });
  const activeComment =
    placedComments.find(thread => thread.id === activeCommentId) ?? null;
  const socketRef = React.useRef<IBoardSubscription | null>(null);
  const lastPointer = React.useRef<{ x: number; y: number } | null>(null);
  const uploadImage = React.useCallback(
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
  const cloudReady = React.useRef(false);
  const lastCloudSave = React.useRef("");
  const saveInFlight = React.useRef(false);
  const saveAbort = React.useRef<AbortController | null>(null);
  const disposed = React.useRef(false);
  const pendingSave = React.useRef<{
    snapshot: BoardStateDoc;
    serialized: string;
  } | null>(null);
  const lastThumbnailHash = React.useRef("");
  const thumbnailTimer = React.useRef<number | null>(null);
  const stateRef = React.useRef(state);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (!(event.metaKey || event.ctrlKey) || event.key !== ".") return;
      event.preventDefault();
      setChromeHidden(hidden => !hidden);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  React.useEffect(() => {
    if (!commentsOpen) return;
    void refreshComments();
  }, [commentsOpen, refreshComments]);

  React.useEffect(() => {
    if (!commentMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCommentMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commentMode]);

  const focusComment = (id: string) => {
    void comments.markRead(id);
    const thread = placedComments.find(item => item.id === id);
    setActiveCommentId(id);
    if (!thread) return;
    const screen = api.viewport.toScreen({ x: thread.x, y: thread.y });
    const left = commentsOpen ? 350 : 100;
    const right = commentsOpen ? 100 : 100;
    let dx = 0;
    let dy = 0;
    if (screen.x < left) dx = left - screen.x;
    if (screen.x > window.innerWidth - right)
      dx = window.innerWidth - right - screen.x;
    if (screen.y < 100) dy = 100 - screen.y;
    if (screen.y > window.innerHeight - 120)
      dy = window.innerHeight - 120 - screen.y;
    if (dx || dy) api.viewport.panBy(dx, dy);
  };

  const applyAgentProposal = async (actions: IAgentAction[]) => {
    api.applyAgentActions(
      actions.filter(action => action.type !== "add_comment"),
    );
    for (const action of actions) {
      if (action.type !== "add_comment") continue;
      try {
        await comments.create(
          action.x,
          action.y,
          action.body,
          action.objectId
            ? {
                objectId: action.objectId,
                offsetX: action.offsetX,
                offsetY: action.offsetY,
              }
            : undefined,
        );
      } catch {
        // The board changes still apply; comments can be retried.
      }
    }
  };

  const hasObjects = state.doc.order.length > 0;
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [dropPhase, setDropPhase] = React.useState<"idle" | "over" | "loading">(
    "idle",
  );
  const [labelEdit, setLabelEdit] = React.useState<{
    id: string;
    value: string;
  } | null>(null);
  const labelCanceled = React.useRef(false);

  React.useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (readOnly) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("[contenteditable], input, textarea")
      ) {
        return;
      }
      if (api.canPaste()) {
        event.preventDefault();
        api.paste();
        return;
      }
      const items = Array.from(event.clipboardData?.items ?? []).filter(
        item => item.kind === "file" && item.type.startsWith("image/"),
      );
      const files = items
        .map(item => item.getAsFile())
        .filter((file): file is File => !!file);
      if (!files.length) return;
      event.preventDefault();
      const frame = document.querySelector<HTMLElement>(".board-frame");
      const rect = frame?.getBoundingClientRect();
      const point = api.viewport.toCanvas(
        rect ? rect.x + rect.width / 2 : window.innerWidth / 2,
        rect ? rect.y + rect.height / 2 : window.innerHeight / 2,
      );
      setDropPhase("loading");
      void (async () => {
        try {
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
            api.addImage(
              uploaded ?? image.src,
              image.size.width,
              image.size.height,
              {
                x: point.x + index * 26,
                y: point.y + index * 26,
              },
            );
            index += 1;
          }
        } finally {
          setDropPhase("idle");
        }
      })();
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [api, readOnly, uploadImage]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        setCommandOpen(open => !open);
        return;
      }
      if (event.key === "Escape" && commandOpen) {
        event.preventDefault();
        event.stopPropagation();
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [commandOpen]);

  React.useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");
    const onDragOver = (event: DragEvent) => {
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
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      if (!event.relatedTarget) setDropPhase("idle");
    };
    const onDrop = (event: DragEvent) => {
      if (readOnly || !hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = event.target as Element | null;
      if (!target?.closest(".board-frame")) {
        setDropPhase("idle");
        return;
      }
      const files = Array.from(event.dataTransfer?.files ?? []).filter(
        file =>
          file.type === "image/png" ||
          file.type === "image/jpeg" ||
          file.type === "image/gif" ||
          file.type === "image/webp",
      );
      if (!files.length) {
        setDropPhase("idle");
        return;
      }
      document.querySelector<HTMLElement>(".board-editor")?.blur();
      const point = api.viewport.toCanvas(event.clientX, event.clientY);
      setDropPhase("loading");
      void (async () => {
        try {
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
        } finally {
          setDropPhase("idle");
        }
      })();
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
  }, [api, readOnly, uploadImage]);

  React.useEffect(() => {
    const onBlur = () => api.clearClipboard();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [api]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "v"
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("[contenteditable], input, textarea")
      ) {
        return;
      }
      if (!api.canPaste()) return;
      event.preventDefault();
      api.paste();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [api]);

  React.useEffect(() => {
    const frame = document.querySelector<HTMLElement>(".board-frame");
    if (!frame) return;
    let startX = 0;
    let startY = 0;
    let edge = false;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        edge = false;
        return;
      }
      startX = event.touches[0]!.clientX;
      startY = event.touches[0]!.clientY;
      edge = startX <= 28 || startX >= window.innerWidth - 28;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!edge || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      if (
        Math.abs(touch.clientX - startX) > Math.abs(touch.clientY - startY) &&
        event.cancelable
      ) {
        event.preventDefault();
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && event.cancelable) {
        event.preventDefault();
      }
    };
    frame.addEventListener("touchstart", onTouchStart, { passive: true });
    frame.addEventListener("touchmove", onTouchMove, { passive: false });
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      frame.removeEventListener("touchstart", onTouchStart);
      frame.removeEventListener("touchmove", onTouchMove);
      frame.removeEventListener("wheel", onWheel);
    };
  }, []);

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

  const captureBoard = async (fit = true) => {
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
      await withTimeout(
        document.fonts?.ready ?? Promise.resolve(),
        1_500,
      ).catch(() => undefined);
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

  const captureBoardThumbnail = async () => {
    const { toCanvas } = await import("html-to-image");
    const frame = document.querySelector<HTMLElement>(".board-frame");
    const bounds = boundsOf(state.doc.order, state.doc, state.positions);
    if (!frame || !bounds) return captureBoard(false);
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (!width || !height) return captureBoard(false);
    const { zoom, x, y } = thumbnailFit(bounds, width, height);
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
    const world = clone.querySelector<HTMLElement>(".board-world");
    if (world) {
      world.style.position = "absolute";
      world.style.left = "0";
      world.style.top = "0";
      world.style.pointerEvents = "none";
      world.style.transformOrigin = "0 0";
      world.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
      world.style.setProperty("--canvas-zoom", String(zoom));
      world.style.setProperty("--board-inv", String(1 / zoom));
    }
    document.body.append(shell);
    try {
      await withTimeout(
        document.fonts?.ready ?? Promise.resolve(),
        1_500,
      ).catch(() => undefined);
      await waitForImages(images);
      return await toCanvas(clone, { pixelRatio: 2, cacheBust: true });
    } catch {
      return captureBoard(false);
    } finally {
      shell.remove();
    }
  };

  const makeThumbnail = async () => {
    const canvas = await captureBoardThumbnail();
    const out = document.createElement("canvas");
    out.width = 640;
    out.height = 400;
    const context = out.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#f6f4ee";
    context.fillRect(0, 0, out.width, out.height);
    const scale = Math.min(
      out.width / canvas.width,
      out.height / canvas.height,
    );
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

  const queueThumbnail = (serialized: string) => {
    if (
      !cloud?.uploadThumbnail ||
      !docId ||
      readOnly ||
      !state.doc.order.length ||
      serialized === lastThumbnailHash.current
    ) {
      return;
    }
    if (thumbnailTimer.current) window.clearTimeout(thumbnailTimer.current);
    thumbnailTimer.current = window.setTimeout(() => {
      void (async () => {
        try {
          const blob = await makeThumbnail();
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

  const exportName = () => fileSlug(state.doc.title);

  const download = downloadUrl;

  const exportPng = () =>
    exportFlight.current.run(async () => {
      setExporting(true);
      setExportError("");
      try {
        const canvas = await captureBoard();
        download(canvas.toDataURL("image/png"), `${exportName()}.png`);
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
        const { jsPDF } = await import("jspdf");
        const canvas = await captureBoard();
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
        pdf.save(`${exportName()}.pdf`);
      } catch {
        setExportError("Could not export this board as PDF.");
      } finally {
        setExporting(false);
      }
    });

  React.useEffect(() => {
    if (!cloud?.subscribe || !docId) return;
    const subscription = cloud.subscribe(
      docId,
      (snapshot, rev) => {
        if (!cloudReady.current) return;
        const current = stateRef.current;
        const active = Boolean(
          current.editing ||
          current.moving ||
          current.settling ||
          current.creating ||
          current.connecting ||
          current.reconnecting ||
          current.lasso ||
          current.pathSnap,
        );
        const serialized = JSON.stringify({
          doc: current.doc,
          positions: current.positions,
        });
        if (active || serialized !== lastCloudSave.current) return;
        if (typeof rev === "number") cloudRev.current = rev;
        lastCloudSave.current = JSON.stringify(snapshot);
        api.applyRemoteSnapshot(snapshot);
      },
      setPresence,
      cursor =>
        setCursors(previous => ({
          ...previous,
          [cursor.clientId]: cursor,
        })),
    );
    socketRef.current = subscription;
    return () => {
      subscription.close();
      socketRef.current = null;
    };
  }, [api, cloud, docId]);

  React.useEffect(() => {
    if (!docId || !cloud || chromeHidden) return;
    let lastSent = 0;
    const onMove = (event: PointerEvent) => {
      const now = performance.now();
      // Cap pointer traffic at 20 Hz; receivers ease between samples in CSS.
      if (now - lastSent < 50) return;
      lastSent = now;
      const point = api.viewport.toCanvas(event.clientX, event.clientY);
      lastPointer.current = point;
      socketRef.current?.sendCursor(point.x, point.y, stateRef.current.editing);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [api, cloud, docId, chromeHidden]);

  React.useEffect(() => {
    const point = lastPointer.current;
    if (!point) return;
    socketRef.current?.sendCursor(point.x, point.y, state.editing);
  }, [state.editing]);

  React.useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const host = target.closest<HTMLElement>("[data-object-id]");
      if (!host) {
        setContextMenu(null);
        return;
      }
      event.preventDefault();
      const id = host.dataset.objectId;
      if (!id) return;
      if (!stateRef.current.selected.includes(id)) api.selectObject(id);
      setContextMenu({ x: event.clientX, y: event.clientY });
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, [api]);

  React.useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".board-context-menu")) {
        return;
      }
      setContextMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [contextMenu]);

  React.useEffect(() => {
    if (!state.connectDrop) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".board-connect-menu")) {
        return;
      }
      api.dismissConnectDrop();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") api.dismissConnectDrop();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [api, state.connectDrop]);

  React.useEffect(() => {
    if (!cloud || !docId) {
      cloudReady.current = true;
      return;
    }
    let canceled = false;
    cloudReady.current = false;
    void withTimeout(cloud.load(docId), 20_000)
      .then(snapshot => {
        if (canceled) return;
        const remote = { doc: snapshot.doc, positions: snapshot.positions };
        const pending = readPendingSave(docId);
        const restored = pending
          ? mergeSnapshots(pending.base, pending.local, remote)
          : remote;
        const restoredSnapshot = {
          doc: restored.doc,
          positions: restored.positions,
        };
        cloudRev.current = snapshot.rev ?? 0;
        conflictRef.current = false;
        conflictAttempts.current = 0;
        // The helper is stable for this effect's purposes.
        // oxlint-disable-next-line react/exhaustive-effect-dependencies
        clearSaveRetry();
        retryDelay.current = 2_000;
        setCloudConflict(false);
        api.replaceSnapshot(restoredSnapshot, true);
        lastCloudSave.current = JSON.stringify(remote);
        if (JSON.stringify(restoredSnapshot) === JSON.stringify(remote)) {
          clearPendingSave(docId);
        } else {
          pendingSave.current = {
            snapshot: restoredSnapshot,
            serialized: JSON.stringify(restoredSnapshot),
          };
        }
        cloudReady.current = true;
        setCloudLoaded(true);
        setCloudStatus("ready");
      })
      .catch(() => {
        if (!canceled) setCloudStatus("error");
      });
    return () => {
      canceled = true;
    };
    // The load effect intentionally keys on the retry counter.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [api, cloud, docId, cloudAttempt]);

  function clearSaveRetry() {
    if (retryTimer.current !== null) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }

  function scheduleSaveRetry() {
    if (disposed.current || conflictRef.current || !cloud || !docId) return;
    clearSaveRetry();
    const delay = retryDelay.current;
    retryDelay.current = Math.min(delay * 2, 30_000);
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null;
      retrySaveRef.current();
    }, delay);
  }

  const recoverConflict = async () => {
    const baseText = lastCloudSave.current;
    if (!cloud || !docId || !baseText || conflictAttempts.current >= 1) {
      return false;
    }
    conflictAttempts.current += 1;
    try {
      const base = JSON.parse(baseText) as BoardStateDoc;
      const latest = await withTimeout(cloud.load(docId), 20_000);
      const current = stateRef.current;
      const merged = mergeSnapshots(
        base,
        { doc: current.doc, positions: current.positions },
        { doc: latest.doc, positions: latest.positions },
      );
      cloudRev.current = latest.rev ?? 0;
      lastCloudSave.current = JSON.stringify({
        doc: latest.doc,
        positions: latest.positions,
      });
      const snapshot = { doc: merged.doc, positions: merged.positions };
      api.replaceSnapshot(snapshot, true);
      pendingSave.current = {
        snapshot,
        serialized: JSON.stringify(snapshot),
      };
      conflictRef.current = false;
      setCloudConflict(false);
      setCloudStatus("saving");
      return true;
    } catch {
      return false;
    }
  };

  const flushSave = async () => {
    if (
      disposed.current ||
      conflictRef.current ||
      !cloud ||
      !docId ||
      saveInFlight.current
    ) {
      return;
    }
    const pending = pendingSave.current;
    if (!pending) return;
    pendingSave.current = null;
    saveInFlight.current = true;
    setCloudStatus("saving");
    const controller = new AbortController();
    saveAbort.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const rev = await cloud.save(
        docId,
        pending.snapshot,
        controller.signal,
        cloudRev.current,
      );
      cloudRev.current = rev;
      conflictAttempts.current = 0;
      clearSaveRetry();
      retryDelay.current = 2_000;
      clearPendingSave(docId);
      lastCloudSave.current = pending.serialized;
      setCloudStatus("ready");
      queueThumbnail(pending.serialized);
    } catch (reason) {
      const baseText = lastCloudSave.current;
      const latestState = stateRef.current;
      if (docId && baseText) {
        try {
          writePendingSave(docId, {
            base: JSON.parse(baseText) as BoardStateDoc,
            local: {
              doc: latestState.doc,
              positions: latestState.positions,
            },
            baseRev: cloudRev.current,
            savedAt: timestamp(),
          });
        } catch {
          // Keep the in-memory queue if storage is unavailable.
        }
      }
      if (
        reason instanceof Error &&
        reason.message.includes("(409)") &&
        (await recoverConflict())
      ) {
        return;
      }
      if (reason instanceof Error && reason.message.includes("(409)")) {
        conflictRef.current = true;
        setCloudConflict(true);
        clearSaveRetry();
      } else {
        scheduleSaveRetry();
      }
      setCloudStatus("error");
    } finally {
      window.clearTimeout(timer);
      if (saveAbort.current === controller) saveAbort.current = null;
      saveInFlight.current = false;
      if (!disposed.current && pendingSave.current) void flushSave();
    }
  };

  const retrySave = () => {
    if (!cloud || !docId || conflictRef.current) return;
    retryDelay.current = 2_000;
    const snapshot = { doc: state.doc, positions: state.positions };
    pendingSave.current = {
      snapshot,
      serialized: JSON.stringify(snapshot),
    };
    void flushSave();
  };

  React.useEffect(() => {
    retrySaveRef.current = retrySave;
  });

  React.useEffect(() => {
    const onOnline = () => retrySaveRef.current();
    const onVisible = () => {
      if (document.visibilityState === "visible") retrySaveRef.current();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  React.useEffect(() => {
    if (!cloud || !docId || !cloudReady.current || conflictRef.current) return;
    const snapshot = { doc: state.doc, positions: state.positions };
    const serialized = JSON.stringify(snapshot);
    if (
      shouldSkipCloudSave(
        serialized,
        lastCloudSave.current,
        saveInFlight.current,
        Boolean(pendingSave.current),
      )
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      pendingSave.current = { snapshot, serialized };
      void flushSave();
    }, 600);
    return () => window.clearTimeout(timer);
    // Thumbnail capture is intentionally tied to a successful save; adding
    // queueThumbnail here would reschedule on every render.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [cloud, docId, state.doc, state.positions]);

  React.useEffect(() => {
    if (!cloud || !docId || !cloudReady.current) return;
    const snapshot = { doc: state.doc, positions: state.positions };
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastCloudSave.current) {
      clearPendingSave(docId);
      return;
    }
    const baseText = lastCloudSave.current;
    if (!baseText) return;
    const timer = window.setTimeout(() => {
      try {
        writePendingSave(docId, {
          base: JSON.parse(baseText) as BoardStateDoc,
          local: snapshot,
          baseRev: cloudRev.current,
          savedAt: timestamp(),
        });
      } catch {
        // Keep the in-memory queue if storage is unavailable.
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [state.doc, state.positions, cloud, docId]);

  React.useEffect(() => {
    const retryLoad = () => {
      if (cloudReady.current) return;
      setCloudStatus("loading");
      setCloudAttempt(value => value + 1);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") retryLoad();
    };
    window.addEventListener("online", retryLoad);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", retryLoad);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Event listeners are installed once for the surface lifetime.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, []);

  React.useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      if (thumbnailTimer.current) window.clearTimeout(thumbnailTimer.current);
      clearSaveRetry();
      saveAbort.current?.abort();
    };
    // Cleanup only.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, []);

  const zoom = state.viewport.zoom || 1;
  const visibleCursors = Object.values(cursors).filter(cursor =>
    presence.some(person => person.clientId === cursor.clientId),
  );
  const remoteEdits: {
    cursor: IBoardCursor;
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[] = [];
  for (const cursor of visibleCursors) {
    const id = cursor.editing;
    if (!id || remoteEdits.some(edit => edit.id === id)) continue;
    const position = state.positions[id];
    const size = state.doc.sizes[id];
    if (!position || !size || !state.doc.objects[id]) continue;
    remoteEdits.push({
      cursor,
      id,
      x: position.x,
      y: position.y,
      width: size.width,
      height: size.height,
    });
  }
  const labelMid = labelEdit
    ? api.connectorLabelPoint(
        state,
        labelEdit.id,
        state.doc.connectors.find(item => item.id === labelEdit.id)?.labelAt ??
          0.5,
      )
    : null;
  const commitLabel = () => {
    if (!labelEdit) return;
    api.setConnectorLabel(labelEdit.id, labelEdit.value);
    setLabelEdit(null);
  };

  const renderedOrder = React.useMemo(() => {
    if (state.doc.order.length <= 80) return state.doc.order;
    const view = api.viewport.visible();
    const scale = state.viewport.zoom || 1;
    const rawWidth = view.right - view.left;
    const rawHeight = view.bottom - view.top;
    const width = rawWidth > 0 ? rawWidth : window.innerWidth / scale;
    const height = rawHeight > 0 ? rawHeight : window.innerHeight / scale;
    const left = rawWidth > 0 ? view.left : -state.viewport.x / scale;
    const top = rawHeight > 0 ? view.top : -state.viewport.y / scale;
    const padX = Math.max(600 / scale, width);
    const padY = Math.max(600 / scale, height);
    const selected = new Set(state.selected);
    return state.doc.order.filter(id => {
      if (selected.has(id) || state.editing === id) return true;
      const position = state.positions[id];
      const size = state.doc.sizes[id];
      if (!position || !size) return true;
      return (
        position.x + size.width >= left - padX &&
        position.x <= left + width + padX &&
        position.y + size.height >= top - padY &&
        position.y <= top + height + padY
      );
    });
  }, [
    api,
    state.doc.order,
    state.doc.sizes,
    state.editing,
    state.positions,
    state.selected,
    state.viewport,
  ]);

  const agentContext = JSON.stringify({
    title: state.doc.title,
    viewport: state.viewport,
    selected: state.selected,
    groups: state.doc.groups ?? [],
    connectors: state.doc.connectors.slice(0, 120).map(connector => ({
      id: connector.id,
      from: connector.from,
      to: connector.to,
      label: connector.label,
    })),
    objects: state.doc.order.slice(0, 80).map(id => {
      const object = state.doc.objects[id];
      const position = state.positions[id];
      const size = state.doc.sizes[id];
      return object && position && size
        ? {
            id,
            kind: object.kind,
            text: object.text.slice(0, 300),
            color: object.color,
            textColor: object.textColor,
            align: object.align,
            fontSize: object.fontSize,
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
          }
        : null;
    }),
  });

  return (
    <>
      <BoardFrame className="board-frame">
        <AdaptiveGrid
          zoom={zoom}
          x={state.viewport.x}
          y={state.viewport.y}
          step={gridWorldSpacing(zoom)}
        />
        <BoardWorld className="board-world">
          <svg
            className="board-edges"
            width={4000}
            height={3000}
            aria-hidden="true"
          >
            <defs>
              <marker
                id="board-cap-arrow"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                markerUnits="strokeWidth"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 Z" fill="context-stroke" />
              </marker>
              <marker
                id="board-cap-circle"
                viewBox="0 0 10 10"
                refX="5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                markerUnits="strokeWidth"
                orient="auto-start-reverse"
              >
                <circle cx="5" cy="5" r="4" fill="context-stroke" />
              </marker>
              <marker
                id="board-cap-diamond"
                viewBox="0 0 10 10"
                refX="5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                markerUnits="strokeWidth"
                orient="auto-start-reverse"
              >
                <path d="M5 0 L10 5 L5 10 L0 5 Z" fill="context-stroke" />
              </marker>
            </defs>
            {state.doc.connectors.map(connector => (
              <BoardConnector
                key={connector.id}
                value={connector.id}
                className="board-edge"
              />
            ))}
            {state.doc.connectors.map(connector => (
              <path
                key={`hit-${connector.id}`}
                className="board-edge-hit"
                d={api.connectorPath(state, connector.id)}
                fill="none"
                onPointerDown={event => {
                  event.stopPropagation();
                  api.selectConnector(connector.id);
                }}
                onDoubleClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  labelCanceled.current = false;
                  setLabelEdit({
                    id: connector.id,
                    value: connector.label ?? "",
                  });
                }}
              />
            ))}
            {state.connecting ? (
              <path
                className="board-edge-draft"
                d={api.draftPath(state)}
                fill="none"
                markerEnd="url(#board-cap-arrow)"
              />
            ) : null}
          </svg>
          {renderedOrder.map(id => {
            const object = state.doc.objects[id];
            if (!object) return null;
            return (
              <ObjectView
                key={id}
                id={id}
                object={object}
                editing={state.editing === id}
                api={api}
              />
            );
          })}
          {canComment ? (
            <CommentPins
              threads={comments.loaded ? placedComments : []}
              selectedId={activeCommentId}
              onSelect={focusComment}
            />
          ) : null}
          <svg
            className="board-edge-caps"
            width={4000}
            height={3000}
            aria-hidden="true"
          >
            {state.doc.connectors.map(connector => {
              const style = connectorStyle(connector);
              return (
                <path
                  key={`cap-${connector.id}`}
                  d={api.connectorPath(state, connector.id)}
                  fill="none"
                  stroke={EDGE_COLORS[style.color].stroke}
                  strokeOpacity={0}
                  strokeWidth={2}
                  markerStart={
                    style.start === "none"
                      ? undefined
                      : `url(#board-cap-${style.start})`
                  }
                  markerEnd={
                    style.end === "none"
                      ? undefined
                      : `url(#board-cap-${style.end})`
                  }
                />
              );
            })}
          </svg>
          {remoteEdits.map(edit => (
            <div
              className="board-remote-edit"
              key={`edit-${edit.id}`}
              style={{
                left: edit.x,
                top: edit.y,
                width: edit.width,
                height: edit.height,
                color: edit.cursor.color ?? "var(--b-accent)",
              }}
            >
              <span
                className="board-remote-edit-name"
                style={{
                  background: edit.cursor.color ?? "var(--b-accent)",
                }}
              >
                {edit.cursor.name}
              </span>
            </div>
          ))}
          {visibleCursors.map(cursor => (
            <div
              className="board-remote-cursor"
              key={cursor.clientId}
              style={{
                left: cursor.x,
                top: cursor.y,
                color: cursor.color ?? "var(--b-accent)",
              }}
            >
              <svg
                width="18"
                height="20"
                viewBox="0 0 18 20"
                aria-hidden="true"
              >
                <path
                  d="M2 1.5 15.5 11l-6.2 1.3 3.2 5.4-3 1.8-3.2-5.4L2 18Z"
                  fill="currentColor"
                  stroke="white"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                className="board-remote-cursor-name"
                style={{ background: cursor.color ?? "var(--b-accent)" }}
              >
                {cursor.name}
              </span>
            </div>
          ))}
          <GapGuides guides={state.gapGuides} />
          <ConnectDropMenu state={state} api={api} />
          {state.doc.connectors.map(connector => {
            if (!connector.label || labelEdit?.id === connector.id) return null;
            const mid = api.connectorLabelPoint(
              state,
              connector.id,
              connector.labelAt ?? 0.5,
            );
            if (!mid) return null;
            return (
              <div
                key={`label-${connector.id}`}
                className="board-edge-label"
                style={{ left: mid.x, top: mid.y }}
                title="Drag to reposition · Double-click to edit"
                onPointerDown={event =>
                  api.dragConnectorLabel(connector.id, event.nativeEvent)
                }
                onDoubleClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  labelCanceled.current = false;
                  setLabelEdit({
                    id: connector.id,
                    value: connector.label ?? "",
                  });
                }}
              >
                {connector.label}
              </div>
            );
          })}
          {labelEdit && labelMid ? (
            <input
              className="board-edge-label board-edge-label-input"
              style={{ left: labelMid.x, top: labelMid.y }}
              value={labelEdit.value}
              maxLength={80}
              autoFocus
              onFocus={event => event.currentTarget.select()}
              onPointerDown={event => event.stopPropagation()}
              onChange={event =>
                setLabelEdit({ ...labelEdit, value: event.target.value })
              }
              onBlur={() => {
                if (labelCanceled.current) {
                  labelCanceled.current = false;
                  return;
                }
                commitLabel();
              }}
              onKeyDown={event => {
                event.stopPropagation();
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitLabel();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  labelCanceled.current = true;
                  setLabelEdit(null);
                }
              }}
            />
          ) : null}
          {state.creating ? (
            state.creating.kind === "diamond" ? (
              <svg
                className="board-create-diamond"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{
                  left: state.creating.x,
                  top: state.creating.y,
                  width: state.creating.width,
                  height: state.creating.height,
                }}
                aria-hidden="true"
              >
                <path
                  d={DIAMOND_PATH}
                  fill="rgba(109, 94, 252, 0.08)"
                  stroke="var(--b-accent)"
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <div
                className={`board-create-preview board-create-preview--${state.creating.kind}`}
                style={{
                  left: state.creating.x,
                  top: state.creating.y,
                  width: state.creating.width,
                  height: state.creating.height,
                }}
              />
            )
          ) : null}
          <AlignmentGuides guides={state.guides} />
          {chromeHidden ? null : (
            <>
              {readOnly ? null : <SelectionView state={state} api={api} />}
              <ConnectorMenu state={state} api={api} />
              <ConnectorPathEditor state={state} api={api} />
              <PathSnapGuide state={state} api={api} />
              {state.reconnecting ? (
                <span
                  className="board-path-reconnect"
                  style={{
                    left: state.reconnecting.x,
                    top: state.reconnecting.y,
                  }}
                />
              ) : null}
            </>
          )}
        </BoardWorld>
        {commentMode && canComment ? (
          <div
            className="board-comment-placer"
            onPointerDown={event => {
              event.preventDefault();
              event.stopPropagation();
              const point = api.viewport.toCanvas(event.clientX, event.clientY);
              const objectId = state.doc.order.reduceRight<string | undefined>(
                (found, id) => {
                  if (found) return found;
                  const position = state.positions[id];
                  const size = state.doc.sizes[id];
                  if (!position || !size) return undefined;
                  const hit =
                    point.x >= position.x &&
                    point.x <= position.x + size.width &&
                    point.y >= position.y &&
                    point.y <= position.y + size.height;
                  return hit ? id : undefined;
                },
                undefined,
              );
              const position = objectId ? state.positions[objectId] : null;
              setCommentDraft({
                x: point.x,
                y: point.y,
                objectId,
                offsetX: position ? point.x - position.x : undefined,
                offsetY: position ? point.y - position.y : undefined,
              });
              setCommentMode(false);
            }}
          />
        ) : null}
        <BoardLasso className="board-lasso" />
      </BoardFrame>
      {dropPhase !== "idle" ? (
        <div
          className="board-drop-overlay"
          data-loading={dropPhase === "loading" ? "" : undefined}
        >
          <div className="board-drop-card">
            <span className="board-drop-mark" aria-hidden="true">
              +
            </span>
            <span>
              {dropPhase === "loading" ? "Adding image…" : "Drop images to add"}
            </span>
          </div>
        </div>
      ) : null}
      {chromeHidden ? null : (
        <>
          <DocumentStatus
            title={state.doc.title}
            users={presence}
            readOnly={readOnly}
            canShare={Boolean(docId)}
            user={user}
            commentCount={comments.loaded ? comments.total : 0}
            commentUnread={comments.loaded ? comments.unread : 0}
            commentsOpen={commentsOpen}
            canComment={canComment}
            historyOpen={historyOpen}
            canHistory={Boolean(docId)}
            agentOpen={agentOpen}
            canAgent={Boolean(docId && user && role !== "viewer")}
            onToggleComments={() => {
              setCommentsOpen(open => !open);
              setHistoryOpen(false);
              setAgentOpen(false);
              setActiveCommentId(null);
            }}
            onToggleHistory={() => {
              setHistoryOpen(open => !open);
              setCommentsOpen(false);
              setAgentOpen(false);
              setActiveCommentId(null);
            }}
            onToggleAgent={() => {
              setAgentOpen(open => !open);
              setCommentsOpen(false);
              setHistoryOpen(false);
              setActiveCommentId(null);
            }}
            signInHref={
              docId
                ? `/login?next=${encodeURIComponent(`/board/${docId}`)}`
                : "/login?next=/board"
            }
            onShare={() => setShareOpen(true)}
            onTitleChange={next => api.setTitle(next)}
          />
          <div className="board-bottom">
            <Toolbar
              state={state}
              api={api}
              readOnly={readOnly}
              canComment={canComment}
              commentMode={commentMode}
              onSearchImages={() => openImageSearch("image")}
              onSearchIcons={() => openImageSearch("icon")}
              onToggleComment={() => setCommentMode(open => !open)}
              onExitComment={() => setCommentMode(false)}
            />
            {readOnly && !canComment ? null : (
              <span className="board-bottom-divider" />
            )}
            <ZoomBar
              state={state}
              api={api}
              onCommand={() => setCommandOpen(true)}
              onExportPng={() => void exportPng()}
              onExportPdf={() => void exportPdf()}
              exporting={exporting}
            />
          </div>
        </>
      )}
      <Autosave state={state} api={api} enabled={!docId} />
      {activeComment && user ? (
        <CommentThreadPopover
          thread={activeComment}
          user={user}
          screen={api.viewport.toScreen({
            x: activeComment.x,
            y: activeComment.y,
          })}
          onClose={() => setActiveCommentId(null)}
          onReply={async body => {
            await comments.reply(activeComment.id, body);
          }}
          onResolve={async () => {
            await comments.resolve(activeComment.id);
            setActiveCommentId(null);
          }}
          onDelete={async () => {
            await comments.remove(activeComment.id);
            setActiveCommentId(null);
          }}
          canDelete={activeComment.createdBy === user.id}
        />
      ) : null}
      {commentDraft && user ? (
        <NewCommentPopover
          screen={api.viewport.toScreen({
            x: commentDraft.x,
            y: commentDraft.y,
          })}
          user={user}
          onCancel={() => setCommentDraft(null)}
          onCreate={async body => {
            const thread = await comments.create(
              commentDraft.x,
              commentDraft.y,
              body,
              commentDraft.objectId
                ? {
                    objectId: commentDraft.objectId,
                    offsetX: commentDraft.offsetX,
                    offsetY: commentDraft.offsetY,
                  }
                : undefined,
            );
            setCommentDraft(null);
            setActiveCommentId(thread.id);
          }}
        />
      ) : null}
      <AgentErrorBoundary>
        <AgentPanel
          key={`${docId ?? ""}:${agentAttempt}`}
          open={agentOpen}
          docId={docId}
          context={agentContext}
          onClose={() => setAgentOpen(false)}
          onApply={actions => void applyAgentProposal(actions)}
          onRetry={() => setAgentAttempt(value => value + 1)}
        />
      </AgentErrorBoundary>
      {exportError ? (
        <div className="board-toast" role="alert">
          <span>{exportError}</span>
          <button
            type="button"
            aria-label="Dismiss export error"
            onClick={() => setExportError("")}
          >
            ×
          </button>
        </div>
      ) : null}
      <VersionPanel
        key={docId}
        open={historyOpen}
        docId={docId}
        canRestore={!readOnly}
        onClose={() => setHistoryOpen(false)}
      />
      <CommentsPane
        open={commentsOpen}
        threads={placedComments}
        total={comments.total}
        unread={comments.unread}
        error={comments.error}
        loaded={comments.loaded}
        onClose={() => {
          setCommentsOpen(false);
          setActiveCommentId(null);
        }}
        onSelect={focusComment}
      />
      {readOnly ? null : (
        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          state={state}
          api={api}
          onSearchImages={() => openImageSearch("image")}
          onSearchIcons={() => openImageSearch("icon")}
        />
      )}
      {!readOnly && imageSearchOpen ? (
        <ImageSearchDialog
          key={imageSearchMode}
          api={api}
          mode={imageSearchMode}
          onClose={() => setImageSearchOpen(false)}
          uploadImage={uploadImage}
          returnFocus={imageSearchFocus}
        />
      ) : null}
      {shareOpen && docId ? (
        <ShareDialog
          key={docId}
          docId={docId}
          role={role}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
      {!readOnly && contextMenu ? (
        <ObjectContextMenu
          state={state}
          api={api}
          at={{
            x: Math.min(contextMenu.x, window.innerWidth - 200),
            y: Math.min(contextMenu.y, window.innerHeight - 340),
          }}
          onClose={() => setContextMenu(null)}
        />
      ) : null}
      {!cloudLoaded && cloud && docId ? (
        <div
          className="board-cloud-screen"
          role="status"
          aria-live="polite"
          aria-busy={cloudStatus !== "error"}
        >
          <div className="board-cloud-screen-card">
            <span>
              {cloudStatus === "error"
                ? "Cloud sync unavailable"
                : "Loading board…"}
            </span>
            {cloudStatus === "error" ? (
              <button
                type="button"
                aria-label="Retry loading board"
                onClick={() => {
                  setCloudStatus("loading");
                  setCloudConflict(false);
                  conflictRef.current = false;
                  setCloudAttempt(value => value + 1);
                }}
              >
                Retry
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {cloudLoaded && cloudStatus === "error" ? (
        <div className="board-cloud-note board-cloud-note--error" role="alert">
          <span>
            {cloudConflict
              ? "Board changed elsewhere. Reload before continuing."
              : "Cloud sync unavailable"}
          </span>
          {cloudConflict ? (
            <button
              type="button"
              aria-label="Reload board"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          ) : (
            <button
              type="button"
              aria-label="Retry cloud sync"
              onClick={retrySave}
            >
              Retry
            </button>
          )}
        </div>
      ) : null}
      {!hasObjects && !chromeHidden ? (
        <div className="board-empty">
          <strong>{readOnly ? "View only" : "Start with a sticky"}</strong>
          <span>
            {readOnly
              ? "Ask the owner for edit access."
              : "Press S, or pick a tool from the toolbar."}
          </span>
        </div>
      ) : null}
    </>
  );
}
