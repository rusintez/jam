import { createConnectorSlot } from "./connector-slot";
import { createSelectionSlots } from "./selection-slots";
import type { SlotFactory } from "@ui-sdk/core";

export const createOverlaySlots = <S extends object, A>(
  slot: SlotFactory<S, A>,
) => ({
  ...createSelectionSlots(slot),
  connector: createConnectorSlot(slot),
});
