import type { LassoDraft, MoveDraft, SlotFactory } from "@ui-sdk/core";
import type { BoardDoc, Point, Tool } from "../model";
import type { ITouchState } from "../engine/touch-state";
import type {
  ConnectDraft,
  CreateDraft,
  ReconnectDraft,
} from "../engine/types";

export type BoardSlotState = {
  theme: "light" | "dark";
  tool: Tool;
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  selectedConnector: string | null;
  connecting: ConnectDraft | null;
  reconnecting: ReconnectDraft | null;
  creating: CreateDraft | null;
  editing: string | null;
  lasso: LassoDraft | null;
  moving: MoveDraft | null;
  settling: MoveDraft | null;
};

export type BoardSlotApi = {
  lasso: {
    touches(state: BoardSlotState, key: string): boolean;
    style(state: BoardSlotState): string | null;
  };
  viewport: {
    get(): { x: number; y: number; zoom: number };
    wheel(event: WheelEvent): void;
    pointerdown(event: PointerEvent): void;
    style(state: BoardSlotState): string;
    rectOf(el: HTMLElement): unknown;
    visible(): { left: number; top: number; right: number; bottom: number };
    reveal(rect: unknown, options?: { padding?: number }): void;
    bindPan(el: HTMLElement): () => void;
  };
  move: {
    dragging(state: BoardSlotState, key: string): boolean;
    pointerdown(event: PointerEvent, key: string, el: HTMLElement): void;
  };
  selection: {
    isSelected(key: string): boolean;
  };
  framePointerDown(event: PointerEvent, el: HTMLElement): void;
  canvasClick(event: MouseEvent): void;
  keyDown(event: KeyboardEvent): void;
  mount(): void;
  moveStyle(state: BoardSlotState, key: string): string | undefined;
  selectionMoveStyle(
    state: BoardSlotState,
    selected: string[],
  ): string | undefined;
  selectObject(key: string): void;
  clearSelectedConnector(): void;
  beginEdit(key: string): void;
  beginSectionMove(event: PointerEvent, key: string): void;
  toggleObject(key: string): void;
  deleteConnector(id: string): void;
  cancelConnect(): void;
  cancelReconnect(): void;
  duplicateSelection(): void;
  removeSelected(): void;
  clearSelection(): void;
  touch: ITouchState;
  nudge(key: string, dx: number, dy: number): void;
  connectorLinePath(state: BoardSlotState, key: string): string;
};

export type BoardSlot = SlotFactory<BoardSlotState, BoardSlotApi>;
