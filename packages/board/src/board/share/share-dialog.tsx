import * as React from "react";
import { copyText } from "../clipboard";
import { timeoutSignal } from "../abort";
import type { BoardRole } from "./types";

type ShareRole = "private" | "viewer" | "editor";

const SHARE_OPTIONS: { value: ShareRole; label: string; detail: string }[] = [
  { value: "private", label: "Private", detail: "Only members can open" },
  {
    value: "viewer",
    label: "View only",
    detail: "Anyone with the link can view",
  },
  {
    value: "editor",
    label: "Can edit",
    detail: "Anyone with the link can edit",
  },
];

function ShareLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <p className="board-share-error" role="alert">
      {message}
      <button
        type="button"
        aria-label="Retry loading sharing settings"
        onClick={onRetry}
      >
        Retry
      </button>
    </p>
  );
}

// The legacy dialog is moved intact; split its hooks in a follow-up.
// oxlint-disable-next-line max-lines-per-function complexity
export function ShareDialog({
  docId,
  role,
  onClose,
}: {
  docId: string;
  role: BoardRole;
  onClose: () => void;
}) {
  const [shareRole, setShareRole] = React.useState<ShareRole>("private");
  const [loaded, setLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  const copyTimer = React.useRef<number | null>(null);
  const cardRef = React.useRef<HTMLElement>(null);
  const savingRef = React.useRef(false);
  const canManage = role === "owner";

  React.useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const node = cardRef.current;
    const focusable = node
      ? [
          ...node.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ]
      : [];
    focusable[0]?.focus();
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !cardRef.current) return;
      const focusable = [
        ...cardRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  React.useEffect(() => {
    let active = true;
    void fetch(`/api/docs/${docId}/share`, {
      signal: timeoutSignal(10_000),
    })
      .then(response => (response.ok ? response.json() : Promise.reject()))
      .then((data: { shareRole?: ShareRole }) => {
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
    // attempt is a deliberate retry trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [docId, attempt]);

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

  const retryLoad = () => {
    setError("");
    setLoaded(false);
    setLoading(true);
    setAttempt(value => value + 1);
  };

  const copy = async () => {
    setError("");
    setCopied(false);
    const ok = await copyText(`${window.location.origin}/board/${docId}`);
    if (!ok) {
      setError("Could not copy the link");
      return;
    }
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      copyTimer.current = null;
      setCopied(false);
    }, 1_600);
  };

  return (
    <div
      className="board-share-backdrop"
      onPointerDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={cardRef}
        className="board-share-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        aria-busy={loading || saving}
      >
        <header>
          <div>
            <h2 id="share-title">Share board</h2>
            <p>Control who can open this link.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {loading ? (
          <p className="board-share-note" role="status">
            Loading…
          </p>
        ) : null}
        <div
          className="board-share-options"
          role="group"
          aria-label="Board access"
        >
          {SHARE_OPTIONS.map(option => (
            <button
              type="button"
              key={option.value}
              className="board-share-option"
              data-active={shareRole === option.value ? "" : undefined}
              aria-pressed={shareRole === option.value}
              disabled={!canManage || !loaded || loading || saving}
              onClick={() => void change(option.value)}
            >
              <span>{option.label}</span>
              <small>{option.detail}</small>
            </button>
          ))}
        </div>
        <div className="board-share-link">
          <input
            readOnly
            value={`${window.location.origin}/board/${docId}`}
            aria-label="Board link"
          />
          <button type="button" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        {!canManage ? (
          <p className="board-share-note">Only the owner can change access.</p>
        ) : null}
        {error ? <ShareLoadError message={error} onRetry={retryLoad} /> : null}
      </section>
    </div>
  );
}
