import { createConnectorSlot } from "./connector-slot";
import { createSelectionSlots } from "./selection-slots";
import type { SlotFactory } from "@ui-sdk/core";
import type { BoardSlotApi, BoardSlotState } from "./types";

export const createOverlaySlots = <
  S extends BoardSlotState,
  A extends BoardSlotApi,
>(
  slot: SlotFactory<S, A>,
) => ({
  ...createSelectionSlots(slot),
  connector: createConnectorSlot(slot),
});
