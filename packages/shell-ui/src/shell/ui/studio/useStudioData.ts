import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactSummary,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load Studio";

export const useThreadArtifacts = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number,
) => {
  const [artifacts, setArtifacts] = React.useState<IArtifactSummary[] | null>(
    null,
  );
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!threadId || !transport.listThreadArtifacts) return;
    transport
      .listThreadArtifacts(threadId)
      .then(next => {
        setArtifacts(next.artifacts);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [threadId, transport]);
  React.useEffect(() => {
    if (refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  return { artifacts, error, refresh: load };
};

export const useArtifactDetail = (
  transport: IShellTransport,
  artifactId: string | null,
  refreshKey: number,
) => {
  const [detail, setDetail] = React.useState<IArtifactDetail | null>(null);
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!artifactId || !transport.getArtifact) return;
    transport
      .getArtifact(artifactId)
      .then(next => {
        setDetail(next);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [artifactId, transport]);
  React.useEffect(() => {
    if (refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  return { detail, error, refresh: load };
};
