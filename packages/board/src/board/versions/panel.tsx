import * as React from "react";
import { useEscapeClose } from "../escape-close";
import {
  authorName,
  timeLabel,
  useVersionActions,
  useVersions,
} from "./use-versions";
import type { Version } from "./types";
import "../versions.css";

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
