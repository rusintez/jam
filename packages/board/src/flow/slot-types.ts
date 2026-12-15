import type { ResizeBox, ResizeHandle } from "@ui-sdk/core";
import type { Edge, NodeMeta } from "./engine";

export type IFlowSlotState = {
  boxes: Record<string, ResizeBox>;
  meta: Record<string, NodeMeta>;
  selected: string[];
  edges: Edge[];
  selectedEdge: string | null;
};

type IDetails = { reason: string; event?: Event; from?: string };

export type IFlowSlotApi = {
  viewport: {
    wheel(event: WheelEvent): void;
    get(): { x: number; y: number; zoom: number };
    keydown(event: KeyboardEvent): void;
    bindPan(el: HTMLElement): () => void;
    style(state: IFlowSlotState): string;
    reveal(rect: unknown, options?: { padding: number }): void;
    rectOf(el: HTMLElement): unknown;
  };
  lasso: {
    pointerdown(event: PointerEvent, el: HTMLElement): void;
    style(state: IFlowSlotState): string | null;
    touches(state: IFlowSlotState, key: string): boolean;
  };
  connect: {
    keydown(event: KeyboardEvent): boolean;
    role(state: IFlowSlotState, key: string): string | undefined;
    pointerdown(event: PointerEvent, key: string, el: HTMLElement): void;
  };
  resize: {
    boxStyle(state: IFlowSlotState, key: string): string | undefined;
    style(state: IFlowSlotState, key: string): string | undefined;
    pointerdown(
      event: PointerEvent,
      key: string,
      handle: ResizeHandle | "move",
      el: HTMLElement,
    ): void;
    keydown(
      event: KeyboardEvent,
      key: string,
      handle: ResizeHandle | "move",
    ): boolean;
    handleAttrs(handle: ResizeHandle): Record<string, unknown>;
  };
  selection: {
    toggleAll(details: IDetails): void;
    extend(key: string, details: IDetails): void;
    anchor(): string | null;
    toggle(key: string, details: IDetails): void;
    isSelected(key: string): boolean;
    choose(key: string, details: IDetails): void;
  };
  clearSelection(): void;
  removeSelected(): void;
  startConnection(key: string): void;
  fitAll(): void;
};
