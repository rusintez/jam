import * as React from "react";
import { copyText } from "../clipboard";
import { timeoutSignal } from "../abort";

export type ShareRole = "private" | "viewer" | "editor";

const readShare = async (docId: string, attempt: number) => {
  const response = await fetch(`/api/docs/${docId}/share?attempt=${attempt}`, {
    signal: timeoutSignal(10_000),
  });
  if (!response.ok) throw new Error("Could not load sharing settings");
  return (await response.json()) as { shareRole?: ShareRole };
};

function useShareLoad(docId: string) {
  const [shareRole, setShareRole] = React.useState<ShareRole>("private");
  const [loaded, setLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    void readShare(docId, attempt)
      .then(data => {
        if (!active) return;
        setLoaded(true);
        if (data.shareRole) setShareRole(data.shareRole);
      })
      .catch(() => {
        if (active) setError("Could not load sharing settings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [docId, attempt]);
  const retry = () => {
    setError("");
    setLoaded(false);
    setLoading(true);
    setAttempt(value => value + 1);
  };
  return { shareRole, setShareRole, loaded, loading, error, setError, retry };
}

function useShareMutation(
  docId: string,
  canManage: boolean,
  shareRole: ShareRole,
  setShareRole: React.Dispatch<React.SetStateAction<ShareRole>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const [saving, setSaving] = React.useState(false);
  const savingRef = React.useRef(false);
  const change = async (next: ShareRole) => {
    if (!canManage || next === shareRole || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/docs/${docId}/share`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ shareRole: next }),
        signal: timeoutSignal(10_000),
      });
      if (!response.ok) throw new Error("Could not update sharing");
      setShareRole(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Update failed");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  return { saving, change };
}

function useCopyLink(
  docId: string,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  const copy = async () => {
    setError("");
    setCopied(false);
    const ok = await copyText(`${window.location.origin}/board/${docId}`);
    if (!ok) {
      setError("Could not copy the link");
      return;
    }
    setCopied(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setCopied(false);
    }, 1_600);
  };
  return { copied, copy };
}

export function useShareSettings(docId: string, canManage: boolean) {
  const load = useShareLoad(docId);
  const mutation = useShareMutation(
    docId,
    canManage,
    load.shareRole,
    load.setShareRole,
    load.setError,
  );
  const copy = useCopyLink(docId, load.setError);
  return { ...load, ...mutation, ...copy };
}
