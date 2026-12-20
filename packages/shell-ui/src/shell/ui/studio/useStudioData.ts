import * as React from "react";
import type {
  IArtifactComment,
  IArtifactDetail,
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load Studio";

export const useThreadArtifacts = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number | string,
) => {
  const [artifacts, setArtifacts] = React.useState<IArtifactSummary[] | null>(
    null,
  );
  const [error, setError] = React.useState("");
  const latestRequest = React.useRef(0);
  const load = React.useCallback(() => {
    const request = ++latestRequest.current;
    if (!threadId || !transport.listThreadArtifacts) return;
    transport
      .listThreadArtifacts(threadId)
      .then(next => {
        if (request !== latestRequest.current) return;
        setArtifacts(next.artifacts);
        setError("");
      })
      .catch(nextError => {
        if (request === latestRequest.current) setError(errorText(nextError));
      });
  }, [threadId, transport]);
  React.useEffect(() => {
    if (typeof refreshKey === "number" && refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  return { artifacts, error, refresh: load };
};

export const useThreadBoards = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number | string,
) => {
  const [boards, setBoards] = React.useState<IBoardSummary[] | null>(() =>
    transport.listThreadBoards ? null : [],
  );
  const [error, setError] = React.useState("");
  const latestRequest = React.useRef(0);
  const load = React.useCallback(() => {
    const request = ++latestRequest.current;
    if (!threadId || !transport.listThreadBoards) return;
    transport
      .listThreadBoards(threadId)
      .then(next => {
        if (request !== latestRequest.current) return;
        setBoards(next.boards);
        setError("");
      })
      .catch(nextError => {
        if (request !== latestRequest.current) return;
        setBoards(current => current ?? []);
        setError(errorText(nextError));
      });
  }, [threadId, transport]);
  React.useEffect(() => {
    if (typeof refreshKey === "number" && refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  return { boards, error, refresh: load };
};

export const useArtifactDetail = (
  transport: IShellTransport,
  artifactId: string | null,
  refreshKey: number | string,
) => {
  const [detail, setDetail] = React.useState<IArtifactDetail | null>(null);
  const [error, setError] = React.useState("");
  const latestRequest = React.useRef(0);
  const load = React.useCallback(() => {
    const request = ++latestRequest.current;
    if (!artifactId || !transport.getArtifact) return;
    transport
      .getArtifact(artifactId)
      .then(next => {
        if (request !== latestRequest.current) return;
        setDetail(next);
        setError("");
      })
      .catch(nextError => {
        if (request === latestRequest.current) setError(errorText(nextError));
      });
  }, [artifactId, transport]);
  React.useEffect(() => {
    if (typeof refreshKey === "number" && refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  const refresh = (updated?: IArtifactComment) => {
    if (updated) {
      setDetail(current => {
        if (current?.artifact.id !== updated.artifactId) return current;
        return {
          ...current,
          comments: current.comments.map(comment =>
            comment.id === updated.id ? updated : comment,
          ),
        };
      });
    }
    load();
  };
  return { detail, error, refresh };
};
