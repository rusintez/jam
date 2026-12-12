type IInteractionState = {
  editing: string | null;
  connecting: ({ targetId: string | null } & Record<string, unknown>) | null;
  reconnecting:
    | ({ id: string; end: "from" | "to" } & Record<string, unknown>)
    | null;
  creating: ({ kind: string } & Record<string, unknown>) | null;
  lasso: unknown | null;
  moving: unknown | null;
  settling: unknown | null;
};

export type IBoardInteraction =
  | { mode: "idle" }
  | { mode: "editing"; id: string }
  | { mode: "connecting"; targetId: string | null }
  | { mode: "reconnecting"; connectorId: string; end: "from" | "to" }
  | { mode: "creating"; kind: string }
  | { mode: "lasso" }
  | { mode: "moving" }
  | { mode: "settling" };

export const boardInteraction = (
  state: IInteractionState,
): IBoardInteraction => {
  if (state.editing) return { mode: "editing", id: state.editing };
  if (state.reconnecting) {
    return {
      mode: "reconnecting",
      connectorId: state.reconnecting.id,
      end: state.reconnecting.end,
    };
  }
  if (state.connecting) {
    return { mode: "connecting", targetId: state.connecting.targetId };
  }
  if (state.creating) return { mode: "creating", kind: state.creating.kind };
  if (state.lasso) return { mode: "lasso" };
  if (state.moving) return { mode: "moving" };
  if (state.settling) return { mode: "settling" };
  return { mode: "idle" };
};
