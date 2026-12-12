import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { saveNow } from "../model";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

export function Autosave({
  state,
  api,
  enabled = true,
}: {
  state: BoardState;
  api: BoardApi;
  enabled?: boolean;
}) {
  const save = React.useCallback(() => {
    if (!enabled) return;
    saveNow(state.doc, state.positions, api.viewport.get());
  }, [state.doc, state.positions, api, enabled]);

  React.useEffect(() => {
    const timer = setTimeout(save, 400);
    return () => clearTimeout(timer);
  }, [save]);

  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("beforeunload", save);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", save);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [save]);

  return null;
}
