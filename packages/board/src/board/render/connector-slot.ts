import { live, type SlotFactory } from "@ui-sdk/core";
import { connectorStyle, EDGE_COLORS } from "../model";
import type { BoardSlotApi, BoardSlotState } from "./types";

export const createConnectorSlot = <S extends object, A>(
  slot: SlotFactory<S, A>,
) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (state, { key, api }) => {
      const typed = state as unknown as BoardSlotState;
      const typedApi = api as unknown as BoardSlotApi;
      const connector = typed.doc.connectors.find(item => item.id === key);
      if (!connector) return {};
      if (
        typed.doc.objects[connector.from.objectId]?.hidden ||
        typed.doc.objects[connector.to.objectId]?.hidden
      ) {
        return {};
      }
      const style = connectorStyle(connector);
      return {
        d: typedApi.connectorLinePath(typed, key),
        fill: "none",
        "data-selected": typed.selectedConnector === key ? "" : undefined,
        style: `stroke:${EDGE_COLORS[style.color].stroke};${
          style.dash === "dashed" ? "stroke-dasharray:7 5;" : ""
        }`,
      };
    },
    live: live((state, { key, api }) => ({
      d: (api as unknown as BoardSlotApi).connectorLinePath(
        state as unknown as BoardSlotState,
        key,
      ),
    })),
  });
