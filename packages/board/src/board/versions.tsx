import * as React from "react";
import { timeoutSignal } from "./abort";
import { useEscapeClose } from "./escape-close";
import "./versions.css";

type Version = {
  id: string;
  createdAt: number;
  label: string | null;
  size: number;
  author: { name?: string | null; email: string } | null;
};

const timeLabel = (timestamp: number) =>
  new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const authorName = (version: Version) =>
  version.author?.name?.trim() ||
  version.author?.email.split("@")[0] ||
  "Someone";

export function HistoryIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </svg>
  );
}

const errorText = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback;

async function readError(response: Response, fallback: string) {
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  return data.error ?? fallback;
}

async function loadVersions(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/versions`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not load history"));
  return (await response.json()) as { versions: Version[] };
}

async function snapshotNow(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/versions`,
    {
      method: "POST",
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not save a version"));
}

async function restoreVersion(docId: string, versionId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/versions/${encodeURIComponent(versionId)}/restore`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not restore"));
}

function useVersions(docId: string | undefined, open: boolean) {
  const [versions, setVersions] = React.useState<Version[]>([]);
  const [error, setError] = React.useState("");
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const currentDoc = React.useRef(docId);

  const load = React.useCallback(async () => {
    if (!docId) return;
    try {
      const data = await loadVersions(docId);
      if (currentDoc.current !== docId) return;
      setVersions(data.versions);
      setError("");
    } catch (reason) {
      if (currentDoc.current === docId) {
        setError(errorText(reason, "Could not load history"));
      }
    }
  }, [docId]);

  React.useEffect(() => {
    currentDoc.current = docId;
    if (!open || !docId) return;
    let active = true;
    void loadVersions(docId)
      .then(data => {
        if (!active) return;
        setVersions(data.versions);
        setError("");
      })
      .catch(reason => {
        if (active) setError(errorText(reason, "Could not load history"));
      })
      .finally(() => {
        if (active) setLoadedDoc(docId);
      });
    return () => {
      active = false;
    };
  }, [open, docId]);

  const loading = Boolean(open && docId && loadedDoc !== docId);
  return { versions, error, setError, load, loading };
}

function useVersionActions(
  docId: string | undefined,
  load: () => Promise<void>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const [busy, setBusy] = React.useState(false);
  const [restoring, setRestoring] = React.useState<string | null>(null);
  const saveRef = React.useRef(false);
  const restoreRef = React.useRef(false);

  const save = async () => {
    if (!docId || saveRef.current) return;
    saveRef.current = true;
    setBusy(true);
    setError("");
    try {
      await snapshotNow(docId);
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not save a version",
      );
    } finally {
      saveRef.current = false;
      setBusy(false);
    }
  };

  const restore = async (version: Version) => {
    if (!docId || restoreRef.current) return;
    restoreRef.current = true;
    if (
      !window.confirm(`Restore the board to ${timeLabel(version.createdAt)}?`)
    ) {
      restoreRef.current = false;
      return;
    }
    setRestoring(version.id);
    try {
      await restoreVersion(docId, version.id);
      window.location.reload();
    } catch (reason) {
      restoreRef.current = false;
      setError(reason instanceof Error ? reason.message : "Could not restore");
      setRestoring(null);
    }
  };

  return { busy, restoring, save, restore };
}

function VersionLoading() {
  return (
    <div className="board-history-empty" role="status">
      Loading history…
    </div>
  );
}

function VersionList({
  versions,
  loading,
  canRestore,
  restoring,
  onRestore,
}: {
  versions: Version[];
  loading: boolean;
  canRestore: boolean;
  restoring: string | null;
  onRestore: (version: Version) => void;
}) {
  if (loading && !versions.length) {
    return <VersionLoading />;
  }
  if (!versions.length) {
    return (
      <div className="board-history-empty" role="status">
        <p>No versions yet.</p>
        <span>History appears after the first autosave.</span>
      </div>
    );
  }
  return (
    <div
      className="board-history-list"
      aria-busy={loading || Boolean(restoring)}
    >
      {versions.map(version => (
        <article className="board-history-item" key={version.id}>
          <div>
            <strong>{version.label ?? "Autosave"}</strong>
            <time>{timeLabel(version.createdAt)}</time>
            <span>{authorName(version)}</span>
          </div>
          {canRestore ? (
            <button
              type="button"
              onClick={() => onRestore(version)}
              disabled={Boolean(restoring)}
            >
              {restoring === version.id ? "Restoring…" : "Restore"}
            </button>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function VersionHistoryHeader({
  busy,
  onClose,
}: {
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <header aria-busy={busy}>
      <div>
        <h2>Version history</h2>
        <span>Autosaved while you work.</span>
      </div>
      <button type="button" aria-label="Close history" onClick={onClose}>
        ×
      </button>
    </header>
  );
}

export function VersionPanel({
  open,
  docId,
  canRestore,
  onClose,
}: {
  open: boolean;
  docId?: string;
  canRestore: boolean;
  onClose: () => void;
}) {
  const { versions, error, setError, load, loading } = useVersions(docId, open);
  const { busy, restoring, save, restore } = useVersionActions(
    docId,
    load,
    setError,
  );
  useEscapeClose(onClose, { enabled: open });
  if (!open) return null;
  const busyHistory = loading || Boolean(restoring);
  return (
    <aside className="board-history-pane" aria-label="Version history">
      <VersionHistoryHeader busy={busyHistory} onClose={onClose} />
      {canRestore ? (
        <button
          type="button"
          className="board-history-snapshot"
          onClick={() => void save()}
          disabled={busy || loading}
        >
          {busy ? "Saving…" : "Snapshot now"}
        </button>
      ) : null}
      {error ? (
        <p className="board-history-error" role="alert">
          {error}
        </p>
      ) : null}
      <VersionList
        versions={versions}
        loading={loading}
        canRestore={canRestore}
        restoring={restoring}
        onRestore={version => void restore(version)}
      />
      <footer>Keeps the latest 50 versions.</footer>
    </aside>
  );
}
