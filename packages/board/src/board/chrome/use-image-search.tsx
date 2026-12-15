import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { IconSurface } from "@uikit/protocol/icon-surface";
import { board } from "../board";
import { createLatestGate } from "../latest-gate";
import { insertSearchImage } from "./image-search/insert";
import { resolveSearch } from "./image-search/search";
import type { ImageSearchResult } from "./image-search-types";

type BoardApi = TypesOf<typeof board>["api"];
type SearchStatus = "idle" | "loading" | "done" | "error";

function useSearchState() {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<ImageSearchResult[]>([]);
  const [selected, setSelected] = React.useState<ImageSearchResult | null>(
    null,
  );
  const [status, setStatus] = React.useState<SearchStatus>("idle");
  const [inserting, setInserting] = React.useState(false);
  const [surface, setSurface] = React.useState<IconSurface>("transparent");
  const [error, setError] = React.useState("");
  const gate = React.useRef(createLatestGate());
  const busy = React.useRef(false);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const changeQuery = (value: string) => {
    setQuery(value);
    gate.current.start();
    setStatus("idle");
    setSelected(null);
    setError("");
  };
  return {
    query,
    changeQuery,
    results,
    setResults,
    selected,
    setSelected,
    status,
    setStatus,
    inserting,
    setInserting,
    surface,
    setSurface,
    error,
    setError,
    gate,
    busy,
    alive,
  };
}

function useSearchRunner(
  state: ReturnType<typeof useSearchState>,
  iconMode: boolean,
) {
  return async () => {
    const value = state.query.trim();
    if (!value) return;
    const seq = state.gate.current.start();
    state.setStatus("loading");
    state.setSelected(null);
    state.setError("");
    const outcome = await resolveSearch(value, iconMode, () =>
      state.gate.current.isCurrent(seq),
    );
    if (!outcome) return;
    state.setResults(outcome.results);
    state.setStatus(outcome.error ? "error" : "done");
  };
}

function useInsertRunner(
  state: ReturnType<typeof useSearchState>,
  api: BoardApi,
  iconMode: boolean,
  onClose: () => void,
  uploadImage?: (file: Blob) => Promise<string | null>,
) {
  return async () => {
    if (!state.selected || state.busy.current) return;
    state.busy.current = true;
    state.setInserting(true);
    state.setError("");
    try {
      await insertSearchImage(
        api,
        state.selected,
        uploadImage,
        state.surface,
        () => state.alive.current,
      );
      if (state.alive.current) onClose();
    } catch {
      state.setError(
        iconMode
          ? "Could not insert that icon."
          : "Could not insert that image.",
      );
    } finally {
      state.busy.current = false;
      state.setInserting(false);
    }
  };
}

export function useImageSearch(
  api: BoardApi,
  mode: "image" | "icon",
  onClose: () => void,
  uploadImage?: (file: Blob) => Promise<string | null>,
) {
  const state = useSearchState();
  const iconMode = mode === "icon";
  return {
    ...state,
    iconMode,
    search: useSearchRunner(state, iconMode),
    insert: useInsertRunner(state, api, iconMode, onClose, uploadImage),
  };
}
