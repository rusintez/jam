import * as React from "react";
import type {
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { activeRuns } from "../../engine/runs";
import { followUpSuggestions } from "../../engine/suggestions";
import type { IShellTransport } from "../../transport/types";

const suggestionCache = new Map<string, string[]>();

type ISuggestionResult = { key: string; suggestions: string[] } | null;

const canFetchSuggestions = (
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
) => {
  if (!transport?.getThreadSuggestions) return false;
  if (activeRuns(snapshot.runs).length > 0) return false;
  const last = snapshot.messages.at(-1);
  return last?.authorKind === "agent";
};

const loadSuggestions = async (
  threadId: string,
  key: string,
  getSuggestions: NonNullable<IShellTransport["getThreadSuggestions"]>,
): Promise<string[] | null> => {
  const next = await getSuggestions(threadId);
  if (next.suggestions.length === 0) return null;
  suggestionCache.set(key, next.suggestions);
  return next.suggestions;
};

const useLoadedSuggestions = (
  threadId: string,
  key: string,
  canFetch: boolean,
  getter: IShellTransport["getThreadSuggestions"],
  fallbackRef: { current: string[] },
): ISuggestionResult => {
  const [result, setResult] = React.useState<ISuggestionResult>(null);
  React.useEffect(() => {
    if (!canFetch) return;
    if (!getter) return;
    if (suggestionCache.has(key)) return;
    let alive = true;
    void loadSuggestions(threadId, key, getter)
      .then(suggestions => {
        if (!alive) return;
        setResult({ key, suggestions: suggestions ?? fallbackRef.current });
      })
      .catch(() => {
        if (alive) setResult({ key, suggestions: fallbackRef.current });
      });
    return () => {
      alive = false;
    };
  }, [canFetch, fallbackRef, getter, key, threadId]);
  return result;
};

export const useThreadSuggestions = (
  snapshot: IThreadSnapshot,
  home: IWorkspaceHome | null | undefined,
  transport: IShellTransport | undefined,
) => {
  const fallback = React.useMemo(
    () => followUpSuggestions(snapshot, home),
    [snapshot, home],
  );
  const fallbackRef = React.useRef(fallback);
  React.useEffect(() => {
    fallbackRef.current = fallback;
  }, [fallback]);
  const canFetch = canFetchSuggestions(snapshot, transport);
  const key = `${snapshot.thread.id}:${snapshot.seq}:${snapshot.messages.length}:${snapshot.plan?.updatedAt ?? 0}`;
  const result = useLoadedSuggestions(
    snapshot.thread.id,
    key,
    canFetch,
    transport?.getThreadSuggestions,
    fallbackRef,
  );
  if (!canFetch) return { suggestions: fallback, loading: false };
  const cached = suggestionCache.get(key);
  if (cached) return { suggestions: cached, loading: false };
  if (result && result.key === key) {
    return { suggestions: result.suggestions, loading: false };
  }
  return { suggestions: [], loading: true };
};
