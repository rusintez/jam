import {
  createChange,
  createLasso,
  createMove,
  createSelection,
  createViewport,
  definePrimitive,
} from "@ui-sdk/core";
import { KIND_LABEL, type BoardSnapshot } from "./model";
import type { IConnectorState } from "./engine/connectors/geometry";
import { connectorBoxOf } from "./engine/connectors/box";
import { createConnectorDisplay } from "./engine/connectors/display";
import { snapMoveDraft } from "./engine/move/draft";
import { createBoardHistory } from "./engine/history";
import { createBoardIds } from "./engine/ids";
import { createSnapshotWiring } from "./engine/snapshot-wiring";
import { createShiftTracker } from "./engine/shift-tracker";
import { createMoveWiring } from "./engine/move-wiring";
import { createInitialBoardState } from "./engine/initial-state";
import { createBoardActions } from "./engine/selection/actions";
import { createEditingActions } from "./engine/editing-actions";
import { createCreateInteractions } from "./engine/create-interactions";
import { createManipulationActions } from "./engine/manipulation-actions";
import { createObjectCreationActions } from "./engine/object-creation";
import { createShellActions } from "./engine/shell-actions";
import { createBoardMoveOptions } from "./engine/move-options";
import { createConnectorInteractions } from "./engine/connectors/interactions";
import { createBoardClipboard } from "./engine/clipboard";
import { createTouchState } from "./engine/touch-state";
import { moveStyleFor, selectionMoveStyleFor } from "./engine/move/style";
import { createFrameSlots } from "./render/frame-slots";
import { createObjectSlot } from "./render/object-slot";
import { createOverlaySlots } from "./render/overlay-slots";

const boardPrimitive = definePrimitive({
  name: "board",
  state: createInitialBoardState,
  controlled: ["selected", "tool"],
  agent: {
    actions: [
      "applyAgentActions",
      "selectObject",
      "setTool",
      "setTitle",
      "undo",
      "redo",
      "fitAll",
    ],
  },
  live: ["viewport", "moving", "settling", "positions", "guides", "gapGuides"],
  api: context => {
    const change = createChange(context);
    const store = context.store;
    const history = createBoardHistory((past, future) =>
      change("history", { past, future }, { reason: "history" }),
    );
    const boardIds = createBoardIds(store.get().doc);
    const shiftTracker = createShiftTracker();
    context.onDestroy(shiftTracker.destroy);

    const clipboard = createBoardClipboard();
    const touch = createTouchState();

    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("frame") ?? null,
      minZoom: () => 0.02,
      maxZoom: () => 4,
    });

    const snapshot = (): BoardSnapshot => history.snapshot(store.get());
    const { pushSnapshot } = history;
    const pushHistory = () => history.push(store.get());

    const setBoardValue = (key: string, value: unknown, reason: string) =>
      change(key as never, value as never, { reason: reason as never });

    const snapshotWiring = createSnapshotWiring({
      getState: () => store.get(),
      setValue: setBoardValue,
      history,
      refreshIds: () => boardIds.refresh(store.get().doc),
      clearClipboard: () => clipboard.clear(),
      setOrigin: () =>
        viewport.setViewport({ x: 0, y: 0, zoom: 1 }, { reason: "imperative" }),
      fitBounds: bounds =>
        viewport.fit(
          {
            left: bounds.x,
            top: bounds.y,
            right: bounds.x + bounds.width,
            bottom: bounds.y + bounds.height,
          },
          { padding: 88 },
        ),
    });
    const { fitAll, undo, redo, replaceSnapshot, applyRemoteSnapshot } =
      snapshotWiring;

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
    const objectActions = createObjectCreationActions({
      getState: () => store.get(),
      setValue: setBoardValue,
      pushHistory,
      ids: boardIds,
      center,
      resetEditSession,
    });
    const { addObject } = objectActions;

    const moveWiring = createMoveWiring({
      getState: () => store.get(),
      center,
      isShiftHeld: () => shiftTracker.isHeld(),
      pushHistory,
      setGuidesNull: () => change("guides", null, { reason: "snap" }),
      setGapGuidesEmpty: () => change("gapGuides", [], { reason: "snap" }),
      setSettling: draft => change("settling", draft, { reason: "settle" }),
      setGuides: guides => change("guides", guides, { reason: "snap" }),
      setGapGuides: guides => change("gapGuides", guides, { reason: "snap" }),
    });
    const { moveDraft, moveSnapHost } = moveWiring;

    type BoardRenderState = ReturnType<typeof store.get>;

    const boxOf = (state: IConnectorState, id: string) =>
      connectorBoxOf(state, id, moveDraft.dragStartPositions());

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

    const connectorDisplay = createConnectorDisplay(boxOf);

    const move = createMove(
      context,
      createBoardMoveOptions({
        getState: () => store.get(),
        setPositions: (value, details) => change("positions", value, details),
        resetHistory: () => moveDraft.resetHistory(),
        snap: (_state, offset, keys) =>
          snapMoveDraft(moveSnapHost(), offset, keys),
        onDraftChange: draft => moveDraft.onDraftChange(draft),
        label: key => {
          const text = store.get().doc.objects[key]?.text.trim();
          return text
            ? text.slice(0, 40)
            : KIND_LABEL[store.get().doc.objects[key]?.kind ?? "text"];
        },
      }),
    );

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
      touch,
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

    const shellActions = createShellActions({
      getState: () => store.get(),
      setValue: setBoardValue,
      cancelCreate,
      cancelConnect,
      cancelReconnect,
      undo,
      redo,
      duplicateSelection,
      groupSelection,
      ungroupSelection,
      copySelection,
      removeSelected,
      deleteConnector,
      clearSelection,
      viewport,
      fitAll,
    });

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
      touch,
      ...objectActions,
      ...shellActions,
      ...boardActions,
      ...editingApi,
      ...connectorInteractions,
      ...createActions,
      ...manipulationActions,
      ...connectorDisplay,
      undo,
      redo,
      fitAll,
      replaceSnapshot,
      applyRemoteSnapshot,
    };
  },
  slots: slot => ({
    ...createFrameSlots(slot),
    object: createObjectSlot(slot),
    ...createOverlaySlots(slot),
  }),
});

export const board = boardPrimitive;
