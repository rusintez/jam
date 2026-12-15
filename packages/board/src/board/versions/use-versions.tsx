import * as React from "react";
import { timeoutSignal } from "../abort";
import type { Version } from "./types";

export const timeLabel = (timestamp: number) =>
  new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export const authorName = (version: Version) =>
  version.author?.name?.trim() ||
  version.author?.email.split("@")[0] ||
  "Someone";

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

export function useVersions(docId: string | undefined, open: boolean) {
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

export function useVersionActions(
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
