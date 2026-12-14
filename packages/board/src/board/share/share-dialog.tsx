import * as React from "react";
import type { BoardRole } from "./types";
import { useShareSettings, type ShareRole } from "./use-share-settings";
import { useShareFocus } from "./use-share-focus";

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

function ShareOptions({
  shareRole,
  loaded,
  loading,
  saving,
  canManage,
  onChange,
}: {
  shareRole: ShareRole;
  loaded: boolean;
  loading: boolean;
  saving: boolean;
  canManage: boolean;
  onChange: (role: ShareRole) => void;
}) {
  return (
    <div className="board-share-options" role="group" aria-label="Board access">
      {SHARE_OPTIONS.map(option => (
        <button
          type="button"
          key={option.value}
          className="board-share-option"
          data-active={shareRole === option.value ? "" : undefined}
          aria-pressed={shareRole === option.value}
          disabled={!canManage || !loaded || loading || saving}
          onClick={() => void onChange(option.value)}
        >
          <span>{option.label}</span>
          <small>{option.detail}</small>
        </button>
      ))}
    </div>
  );
}

function ShareLink({
  docId,
  copied,
  onCopy,
}: {
  docId: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="board-share-link">
      <input
        readOnly
        value={`${window.location.origin}/board/${docId}`}
        aria-label="Board link"
      />
      <button type="button" onClick={onCopy}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

function ShareHeader({ onClose }: { onClose: () => void }) {
  return (
    <header>
      <div>
        <h2 id="share-title">Share board</h2>
        <p>Control who can open this link.</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Close">
        ×
      </button>
    </header>
  );
}

function ShareNotes({
  canManage,
  error,
  onRetry,
}: {
  canManage: boolean;
  error: string;
  onRetry: () => void;
}) {
  return (
    <>
      {!canManage ? (
        <p className="board-share-note">Only the owner can change access.</p>
      ) : null}
      {error ? <ShareLoadError message={error} onRetry={onRetry} /> : null}
    </>
  );
}

function ShareCard({
  docId,
  role,
  cardRef,
  onClose,
  state,
}: {
  docId: string;
  role: BoardRole;
  cardRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  state: ReturnType<typeof useShareSettings>;
}) {
  const canManage = role === "owner";
  return (
    <section
      ref={cardRef}
      className="board-share-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-title"
      aria-busy={state.loading || state.saving}
    >
      <ShareHeader onClose={onClose} />
      {state.loading ? (
        <p className="board-share-note" role="status">
          Loading…
        </p>
      ) : null}
      <ShareOptions
        shareRole={state.shareRole}
        loaded={state.loaded}
        loading={state.loading}
        saving={state.saving}
        canManage={canManage}
        onChange={next => void state.change(next)}
      />
      <ShareLink
        docId={docId}
        copied={state.copied}
        onCopy={() => void state.copy()}
      />
      <ShareNotes
        canManage={canManage}
        error={state.error}
        onRetry={state.retry}
      />
    </section>
  );
}

export function ShareDialog({
  docId,
  role,
  onClose,
}: {
  docId: string;
  role: BoardRole;
  onClose: () => void;
}) {
  const cardRef = React.useRef<HTMLElement>(null);
  const state = useShareSettings(docId, role === "owner");
  useShareFocus(cardRef, onClose);
  return (
    <div
      className="board-share-backdrop"
      onPointerDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <ShareCard
        docId={docId}
        role={role}
        cardRef={cardRef}
        onClose={onClose}
        state={state}
      />
    </div>
  );
}
