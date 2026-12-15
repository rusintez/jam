import {
  createChange,
  createLasso,
  createMove,
  createSelection,
  createViewport,
  definePrimitive,
} from "@ui-sdk/core";
import {
  boundsOf,
  KIND_LABEL,
  type BoardSnapshot,
  type BoardStateDoc,
  type ObjectKind,
  type Point,
  type Tool,
} from "./model";
import { GRID } from "./engine/geometry";
import { focusCode } from "./engine/dom";
import type { GapGuide, ResizeHandle } from "./engine/types";
export {
  GRID,
  SIDES,
  curveControls,
  curveSamples,
  elbowPoints,
  gapDeltaFor,
  overlap,
  polylineMidpoint,
  roundedPath,
  sideNormal,
  sidePoint,
  simplifyRoute,
  snap,
  snapAngle,
  snapUp,
  trimTo,
} from "./engine/geometry";
export {
  curvePath,
  doglegEnd,
  doglegStart,
  normalizeRoute,
  customElbowRoute,
} from "./engine/routes";
export { handleCursor, toolKind } from "./engine/controls";
export {
  focusCode,
  objectAtPoint,
  pruneGroups,
  snapImageSize,
  suppressNextClick,
} from "./engine/dom";
export type {
  Box,
  ConnectDrop,
  ConnectDraft,
  CreateDraft,
  GapCandidate,
  GapGuide,
  ReconnectDraft,
  ResizeHandle,
} from "./engine/types";

import {
  computeConnectorGeometry,
  draftPathFor,
  type IConnectorState,
} from "./engine/connectors/geometry";
import { connectorLabelPointFor } from "./engine/connectors/label";
import { createMoveDraftHandler, snapMoveDraft } from "./engine/move/draft";
import { createBoardHistory } from "./engine/history";
import { createBoardIds } from "./engine/ids";
import {
  remoteSnapshotPatch,
  replaceBoardSnapshot,
  restoreSnapshotEntry,
  type ISnapshotHost,
} from "./engine/snapshot-controller";
import { createInitialBoardState } from "./engine/initial-state";
import { createBoardActions } from "./engine/selection/actions";
import { createEditingActions } from "./engine/editing-actions";
import { createCreateInteractions } from "./engine/create-interactions";
import { createManipulationActions } from "./engine/manipulation-actions";
import { createConnectorInteractions } from "./engine/connectors/interactions";
import { planObjectCreation } from "./engine/create-object";
import { imageDisplaySize, normalizeImagePatch } from "./engine/image-ops";
import { handleBoardKey } from "./engine/keyboard";
import { createBoardClipboard } from "./engine/clipboard";
import { moveStyleFor, selectionMoveStyleFor } from "./engine/move/style";
import { createFrameSlots } from "./render/frame-slots";
import { createObjectSlot } from "./render/object-slot";
import { createOverlaySlots } from "./render/overlay-slots";

const boardPrimitive = definePrimitive({
  name: "board",
  state: createInitialBoardState,
  live: ["viewport", "moving", "settling", "positions", "guides", "gapGuides"],
  api: context => {
    const change = createChange(context);
    const store = context.store;
    const history = createBoardHistory((past, future) =>
      change("history", { past, future }, { reason: "history" }),
    );
    const boardIds = createBoardIds(store.get().doc);
    let shiftHeld = false;
    const trackShift = (event: KeyboardEvent | PointerEvent) => {
      shiftHeld = event.shiftKey;
    };
    const clearShift = () => {
      shiftHeld = false;
    };
    window.addEventListener("keydown", trackShift);
    window.addEventListener("keyup", trackShift);
    window.addEventListener("pointerdown", trackShift, true);
    window.addEventListener("blur", clearShift);
    context.onDestroy(() => {
      window.removeEventListener("keydown", trackShift);
      window.removeEventListener("keyup", trackShift);
      window.removeEventListener("pointerdown", trackShift, true);
      window.removeEventListener("blur", clearShift);
    });

    const clipboard = createBoardClipboard();

    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("frame") ?? null,
      minZoom: () => 0.02,
      maxZoom: () => 4,
    });

    const snapshot = (): BoardSnapshot => history.snapshot(store.get());
    const { pushSnapshot } = history;
    const pushHistory = () => history.push(store.get());

    const fitAll = () => {
      const state = store.get();
      const bounds = boundsOf(state.doc.order, state.doc, state.positions);
      if (!bounds) {
        viewport.setViewport({ x: 0, y: 0, zoom: 1 }, { reason: "imperative" });
        return;
      }
      viewport.fit(
        {
          left: bounds.x,
          top: bounds.y,
          right: bounds.x + bounds.width,
          bottom: bounds.y + bounds.height,
        },
        { padding: 88 },
      );
    };

    const setBoardValue = (key: string, value: unknown, reason: string) =>
      change(key as never, value as never, { reason: reason as never });

    const snapshotHost: ISnapshotHost = {
      getState: () => store.get(),
      setValue: setBoardValue,
      clearHistory: () => history.clear(),
      clearClipboard: () => clipboard.clear(),
      refreshIds: () => boardIds.refresh(store.get().doc),
      fitAll,
    };

    const restore = (entry: BoardSnapshot) =>
      restoreSnapshotEntry(snapshotHost, entry);

    const undo = () => history.undo(store.get(), restore);
    const redo = () => history.redo(store.get(), restore);

    const replaceSnapshot = (incoming: BoardStateDoc, fit = true) =>
      replaceBoardSnapshot(snapshotHost, incoming, fit);

    const applyRemoteSnapshot = (incoming: BoardStateDoc) => {
      const patch = remoteSnapshotPatch(store.get(), incoming);
      if (!patch) return;
      change("doc", incoming.doc, { reason: "sync" });
      change("positions", incoming.positions, { reason: "sync" });
      change("selected", patch.selected, { reason: "sync" });
      change("selectedConnector", patch.selectedConnector, { reason: "sync" });
      change("editing", null, { reason: "sync" });
      boardIds.refresh(store.get().doc);
    };

    const center = () => {
      const frame = context.element("frame");
      if (!frame) return { x: 0, y: 0 };
      const rect = frame.getBoundingClientRect();
      return viewport.toCanvas(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
    };

    const actions = createBoardActions({
      getState: () => store.get(),
      setValue: setBoardValue,
      pushHistory,
      ids: boardIds,
      clipboard,
      center,
    });
    const { removeObject, ...boardActions } = actions;
    const {
      removeSelected,
      groupSelection,
      ungroupSelection,
      duplicateSelection,
      copySelection,
      clearSelection,
    } = boardActions;

    const editingActions = createEditingActions({
      getState: () => store.get(),
      setValue: setBoardValue,
      pushHistory,
      snapshot,
      pushSnapshot,
      removeObject,
    });
    const { resetEditSession, ...editingApi } = editingActions;

    const moveDraft = createMoveDraftHandler({
      getPositions: () => store.get().positions,
      getGapGuides: () => store.get().gapGuides,
      getSettling: () => store.get().settling,
      pushHistory: () => pushHistory(),
      setGuidesNull: () => change("guides", null, { reason: "snap" }),
      clearGapGuides: () => change("gapGuides", [], { reason: "snap" }),
      setSettling: draft => change("settling", draft, { reason: "settle" }),
    });

    const moveSnapHost = () => ({
      getState: () => store.get(),
      center,
      shiftHeld: () => shiftHeld,
      setGuides: (guides: { x: number | null; y: number | null } | null) =>
        change("guides", guides, { reason: "snap" }),
      setGapGuides: (guides: GapGuide[]) =>
        change("gapGuides", guides, { reason: "snap" }),
    });

    type BoardRenderState = ReturnType<typeof store.get>;

    const boxOf = (state: IConnectorState, id: string) => {
      const position = state.positions[id];
      const size = state.doc.sizes[id];
      if (!position || !size) return null;
      const activeMove = state.moving ?? state.settling;
      let offset =
        activeMove && activeMove.keys.includes(id) ? activeMove : null;
      const starts = moveDraft.dragStartPositions();
      if (!state.moving && state.settling && offset && starts) {
        const start = starts[id];
        if (start && (position.x !== start.x || position.y !== start.y)) {
          offset = null;
        }
      }
      return {
        x: position.x + (offset?.dx ?? 0),
        y: position.y + (offset?.dy ?? 0),
        width: size.width,
        height: size.height,
      };
    };

    const connectorInteractions = createConnectorInteractions({
      getState: () => store.get(),
      setValue: setBoardValue,
      pushHistory,
      ids: boardIds,
      toCanvas: (x, y) => viewport.toCanvas(x, y),
      boxOf,
    });
    const { cancelConnect, cancelReconnect, deleteConnector } =
      connectorInteractions;

    const connectorGeometry = (state: BoardRenderState, id: string) =>
      computeConnectorGeometry(state, id, boxOf);
    const connectorPath = (state: BoardRenderState, id: string) =>
      connectorGeometry(state, id)?.path ?? "";
    const connectorLinePath = (state: BoardRenderState, id: string) =>
      connectorGeometry(state, id)?.linePath ?? "";
    const connectorMidpoint = (state: BoardRenderState, id: string) =>
      connectorGeometry(state, id)?.mid ?? null;
    const connectorRoute = (state: BoardRenderState, id: string) =>
      connectorGeometry(state, id)?.points ?? [];
    const connectorLabelPoint = (
      state: BoardRenderState,
      id: string,
      at = 0.5,
    ) => connectorLabelPointFor(state, id, boxOf, at);
    const draftPath = (state: BoardRenderState) => draftPathFor(state, boxOf);
    const addObject = (
      kind: ObjectKind,
      at?: Point,
      bounds?: { x: number; y: number; width: number; height: number },
      content?: {
        text?: string;
        html?: string;
        size?: { width: number; height: number };
        autoWidth?: boolean;
      },
    ) => {
      const state = store.get();
      resetEditSession();
      const plan = planObjectCreation({
        kind,
        point: at ?? center(),
        bounds,
        content,
        id: boardIds.objectId(),
      });
      pushHistory();
      change(
        "doc",
        {
          ...state.doc,
          objects: { ...state.doc.objects, [plan.id]: plan.object },
          sizes: { ...state.doc.sizes, [plan.id]: { ...plan.size } },
          order:
            kind === "section"
              ? [plan.id, ...state.doc.order]
              : [...state.doc.order, plan.id],
        },
        { reason: "create" },
      );
      change(
        "positions",
        { ...state.positions, [plan.id]: plan.position },
        { reason: "create" },
      );
      change("selected", [plan.id], { reason: "create" });
      change("selectedConnector", null, { reason: "create" });
      change(
        "editing",
        kind === "image" || kind === "section" ? null : plan.id,
        {
          reason: "create",
        },
      );
      change("tool", "select", { reason: "create" });
    };

    const addCodeBlock = () => {
      addObject("text", undefined, undefined, {
        text: "",
        html: '<pre><code class="language-auto"></code></pre>',
        size: { width: 420, height: 180 },
        autoWidth: false,
      });

      requestAnimationFrame(() => {
        if (!focusCode()) requestAnimationFrame(focusCode);
      });
    };

    const addImage = (
      src: string,
      width: number,
      height: number,
      at?: Point,
      alt = "Image",
      icon = false,
    ) => {
      if (
        !/^data:image\/(?:png|jpeg|gif|webp|svg\+xml);/i.test(src) &&
        !/^\/api\/assets\/[^/]+\/[^/]+$/.test(src)
      ) {
        return;
      }
      const size = imageDisplaySize(width, height, icon);
      const safeAlt = alt
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;");
      addObject("image", at, undefined, {
        html: `<img src="${src}" alt="${safeAlt}"${icon ? ' data-icon="true"' : ""} />`,
        size,
      });
    };

    const normalizeImage = (
      id: string,
      naturalWidth: number,
      naturalHeight: number,
    ) => {
      const patch = normalizeImagePatch(
        store.get(),
        id,
        naturalWidth,
        naturalHeight,
      );
      if (!patch) return;
      change("doc", patch.doc, { reason: "image" });
      change("positions", patch.positions, { reason: "image" });
    };

    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      set: (value, details) => {
        moveDraft.resetHistory();
        return change("positions", value, details);
      },
      group: key => {
        const selected = store.get().selected;
        return selected.includes(key) && selected.length > 1 ? selected : [key];
      },
      scale: () => store.get().viewport.zoom,
      // The snap callback already resolves grid/guide alignment; rounding the
      // committed offset again would knock it off the guide.
      step: () => 1,
      largeStep: () => GRID * 10,
      snap: ({ dx, dy }, { keys }) =>
        snapMoveDraft(moveSnapHost(), { dx, dy }, keys),
      onDraftChange: draft => moveDraft.onDraftChange(draft),
      label: key => {
        const text = store.get().doc.objects[key]?.text.trim();
        return text
          ? text.slice(0, 40)
          : KIND_LABEL[store.get().doc.objects[key]?.kind ?? "text"];
      },
    });

    const selection = createSelection(context, {
      key: "selected",
      set: (value, details) => {
        if (store.get().selectedConnector) {
          change("selectedConnector", null, { reason: "select" });
        }
        return change("selected", value, details);
      },
      order: () => store.get().doc.order,
      multiple: () => true,
      selectable: key => key in store.get().doc.objects,
    });

    const lasso = createLasso(context, {
      slot: "object",
      draft: "lasso",
      selected: () => store.get().selected,
      set: (keys, details) => {
        if (store.get().selectedConnector) {
          change("selectedConnector", null, { reason: "select" });
        }
        return change("selected", keys, details);
      },
    });

    const createActions = createCreateInteractions({
      getState: () => store.get(),
      setValue: setBoardValue,
      viewportPointerDown: event => viewport.pointerdown(event),
      lassoPointerDown: (event, el) => lasso.pointerdown(event, el),
      toCanvas: (x, y) => viewport.toCanvas(x, y),
      addObject: (kind, at, bounds) => addObject(kind, at, bounds),
      clearSelection,
    });
    const { cancelCreate } = createActions;

    const manipulationActions = createManipulationActions({
      getState: () => store.get(),
      setValue: setBoardValue,
      pushHistory,
      getZoom: () => viewport.get().zoom,
    });

    const setTool = (tool: Tool) => {
      if (tool !== "select") {
        const state = store.get();
        if (state.editing) {
          const active = document.activeElement;
          if (active instanceof HTMLElement && active.isContentEditable) {
            active.blur();
          }
        }
        if (state.selected.length) {
          change("selected", [], { reason: "tool" });
        }
        if (state.selectedConnector) {
          change("selectedConnector", null, { reason: "tool" });
        }
        if (state.editing) {
          change("editing", null, { reason: "tool" });
        }
      }
      change("tool", tool, { reason: "tool" });
    };

    const keyDown = (event: KeyboardEvent) =>
      handleBoardKey(event, {
        state: store.get(),
        cancelCreate,
        cancelConnect,
        cancelReconnect,
        undo,
        redo,
        duplicateSelection,
        groupSelection,
        ungroupSelection,
        selectAll: () =>
          change("selected", [...store.get().doc.order], {
            reason: "select-all",
          }),
        copySelection,
        removeSelected,
        deleteConnector,
        clearSelection,
        setTool,
        zoomBy: factor => viewport.zoomBy(factor),
        zoomTo: zoom => viewport.zoomTo(zoom),
        panBy: (x, y) => viewport.panBy(x, y),
      });

    const mount = () => {
      if (!store.get().needsFit) return;
      fitAll();
      change("needsFit", false, { reason: "mount" });
    };

    const exportJson = () => {
      const state = store.get();
      const payload = JSON.stringify(
        { doc: state.doc, positions: state.positions },
        null,
        2,
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${state.doc.title.replace(/\s+/g, "-").toLowerCase()}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    };

    const selectionMoveStyle = (state: BoardRenderState, keys: string[]) =>
      selectionMoveStyleFor(state, keys, moveDraft.dragStartPositions());
    const moveStyle = (state: BoardRenderState, key: string) =>
      moveStyleFor(state, key, moveDraft.dragStartPositions());

    return {
      viewport,
      move,
      moveStyle,
      selectionMoveStyle,
      selection,
      lasso,
      setTool,
      addObject,
      addCodeBlock,
      addImage,
      normalizeImage,
      keyDown,
      ...boardActions,
      ...editingApi,
      ...connectorInteractions,
      ...createActions,
      ...manipulationActions,
      connectorLabelPoint,
      connectorPath,
      connectorLinePath,
      connectorMidpoint,
      connectorRoute,
      draftPath,
      undo,
      redo,
      fitAll,
      replaceSnapshot,
      applyRemoteSnapshot,
      mount,
      exportJson,
    };
  },
  slots: slot => ({
    ...createFrameSlots(slot),
    object: createObjectSlot(slot),
    ...createOverlaySlots(slot),
  }),
});

export const board = boardPrimitive;
export type BoardResizeHandle = ResizeHandle;
