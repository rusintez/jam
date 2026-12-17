import * as React from "react";
import type { IAuditEvent, IAuditList } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

const PAGE_SIZE = 50;

type IAuditResult = {
  key: string;
  events: IAuditEvent[];
  nextCursor: string | null;
  error: string;
};

type IAuditRequest = { kind: string; actor: string; before?: string };

type IAuditPage = {
  result: IAuditResult | null;
  setResult: React.Dispatch<React.SetStateAction<IAuditResult | null>>;
  loadingMore: boolean;
  setLoadingMore: React.Dispatch<React.SetStateAction<boolean>>;
  key: string;
};

type IAuditPagination = {
  transport: IShellTransport;
  workspaceId: string;
  kind: string;
  actor: string;
  requestRef: { current: number };
  current: IAuditResult | null;
  key: string;
  loadingMore: boolean;
  setLoadingMore: React.Dispatch<React.SetStateAction<boolean>>;
  setResult: React.Dispatch<React.SetStateAction<IAuditResult | null>>;
};

const keyOf = (workspaceId: string, kind: string, actor: string) =>
  `${workspaceId}\u0000${kind}\u0000${actor}`;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load activity";

const requestPage = (
  transport: IShellTransport,
  workspaceId: string,
  query: IAuditRequest,
): Promise<IAuditList> => {
  if (!transport.listWorkspaceAudit) {
    return Promise.reject(new Error("Activity is unavailable"));
  }
  return transport.listWorkspaceAudit(workspaceId, {
    ...query,
    limit: PAGE_SIZE,
  });
};

const mergePage = (
  current: IAuditResult | null,
  key: string,
  page: IAuditList,
) => {
  if (!current || current.key !== key) return current;
  return {
    ...current,
    events: [...current.events, ...page.events],
    nextCursor: page.nextCursor,
    error: "",
  };
};

const mergeError = (
  current: IAuditResult | null,
  key: string,
  error: unknown,
) =>
  !current || current.key !== key
    ? current
    : { ...current, error: errorText(error) };

const useAuditPage = (
  transport: IShellTransport,
  workspaceId: string,
  kind: string,
  actor: string,
  requestRef: { current: number },
): IAuditPage => {
  const [result, setResult] = React.useState<IAuditResult | null>(null);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const key = keyOf(workspaceId, kind, actor);
  React.useEffect(() => {
    const id = ++requestRef.current;
    const nextKey = keyOf(workspaceId, kind, actor);
    const apply = (next: IAuditResult) => {
      if (requestRef.current !== id) return;
      setLoadingMore(false);
      setResult(next);
    };
    requestPage(transport, workspaceId, { kind, actor })
      .then(page =>
        apply({
          key: nextKey,
          events: page.events,
          nextCursor: page.nextCursor,
          error: "",
        }),
      )
      .catch(error =>
        apply({
          key: nextKey,
          events: [],
          nextCursor: null,
          error: errorText(error),
        }),
      );
  }, [actor, kind, requestRef, transport, workspaceId]);
  return { result, setResult, loadingMore, setLoadingMore, key };
};

const selectAuditView = (
  result: IAuditResult | null,
  key: string,
  loadingMore: boolean,
) => {
  const current = result?.key === key ? result : null;
  if (!current) {
    return {
      current: null,
      events: null,
      nextCursor: null,
      loading: true,
      loadingMore: false,
      error: "",
    };
  }
  return {
    current,
    events: current.events,
    nextCursor: current.nextCursor,
    loading: false,
    loadingMore,
    error: current.error,
  };
};

const useAuditLoadMore = (input: IAuditPagination) => {
  const { transport, workspaceId, kind, actor, requestRef, current } = input;
  return () => {
    const before = current?.nextCursor;
    if (!before || input.loadingMore) return;
    const id = requestRef.current;
    input.setLoadingMore(true);
    requestPage(transport, workspaceId, { kind, actor, before })
      .then(page => {
        if (requestRef.current === id) {
          input.setResult(existing => mergePage(existing, input.key, page));
        }
      })
      .catch(error => {
        if (requestRef.current === id) {
          input.setResult(existing => mergeError(existing, input.key, error));
        }
      })
      .finally(() => {
        if (requestRef.current === id) input.setLoadingMore(false);
      });
  };
};

export function useAuditEvents(
  transport: IShellTransport,
  workspaceId: string,
) {
  const [kind, setKind] = React.useState("");
  const [actor, setActor] = React.useState("");
  const requestRef = React.useRef(0);
  const page = useAuditPage(transport, workspaceId, kind, actor, requestRef);
  const view = selectAuditView(page.result, page.key, page.loadingMore);
  const loadMore = useAuditLoadMore({
    transport,
    workspaceId,
    kind,
    actor,
    requestRef,
    current: view.current,
    key: page.key,
    loadingMore: page.loadingMore,
    setLoadingMore: page.setLoadingMore,
    setResult: page.setResult,
  });
  const clear = () => {
    setKind("");
    setActor("");
  };
  return {
    kind,
    setKind,
    actor,
    setActor,
    events: view.events,
    nextCursor: view.nextCursor,
    loading: view.loading,
    loadingMore: view.loadingMore,
    error: view.error,
    loadMore,
    clear,
  };
}
