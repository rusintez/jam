import type { LassoDraft, MoveDraft, Viewport } from "@ui-sdk/core";
import {
  createSeed,
  loadSaved,
  type BoardStateDoc,
  type SavedViewport,
  type Tool,
} from "../model";
import { hasFormatting, sanitizeHtml } from "../rich-text/sanitize";
import type {
  ConnectDraft,
  ConnectDrop,
  CreateDraft,
  GapGuide,
  ReconnectDraft,
} from "./types";

const fixRestoredCodeText = (
  object: BoardStateDoc["doc"]["objects"][string],
  doc: BoardStateDoc["doc"],
) => {
  if (
    object.kind !== "text" ||
    !object.autoWidth ||
    !object.html ||
    !/<pre[\s>]/i.test(object.html)
  ) {
    return;
  }
  object.autoWidth = false;
  const size = doc.sizes[object.id];
  if (size) size.width = Math.max(424, size.width);
};

const sanitizeRestored = (
  restored: (BoardStateDoc & { viewport?: SavedViewport }) | null,
) => {
  if (!restored) return;
  for (const object of Object.values(restored.doc.objects)) {
    if (!object.html) continue;
    const clean = sanitizeHtml(object.html);
    object.html = hasFormatting(clean) ? clean : undefined;
    fixRestoredCodeText(object, restored.doc);
  }
};

const storedTheme = () =>
  typeof localStorage !== "undefined" &&
  localStorage.getItem("uikit-board-theme") === "dark"
    ? "dark"
    : "light";

export const createInitialBoardState = () => {
  const restored = loadSaved();
  sanitizeRestored(restored);
  const seed = createSeed();
  return {
    theme: storedTheme() as "light" | "dark",
    viewport: (restored?.viewport ?? {
      x: 0,
      y: 0,
      zoom: 1,
    }) as Viewport,
    doc: restored?.doc ?? seed.doc,
    positions: restored?.positions ?? seed.positions,
    selected: [] as string[],
    selectedConnector: null as string | null,
    connecting: null as ConnectDraft | null,
    connectDrop: null as ConnectDrop | null,
    reconnecting: null as ReconnectDraft | null,
    pathSnap: null as { axis: "x" | "y"; value: number } | null,
    guides: null as { x: number | null; y: number | null } | null,
    gapGuides: [] as GapGuide[],
    creating: null as CreateDraft | null,
    editing: null as string | null,
    tool: "select" as Tool,
    moving: null as MoveDraft | null,
    settling: null as MoveDraft | null,
    lasso: null as LassoDraft | null,
    history: { past: 0, future: 0 },
    needsFit: !restored?.viewport,
  };
};
