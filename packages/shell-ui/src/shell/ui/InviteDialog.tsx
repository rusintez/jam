import * as React from "react";
import { CloseIcon } from "./icons";

function InviteHeader({ onClose }: { onClose: () => void }) {
  return (
    <header className="shell-modal-head">
      <div>
        <h2>Invite teammate</h2>
        <p>
          They get access to this thread only. CoS, Library, and workspace
          settings stay private to you.
        </p>
      </div>
      <button
        type="button"
        className="shell-icon-button"
        aria-label="Close invite"
        onClick={onClose}
      >
        {CloseIcon}
      </button>
    </header>
  );
}

function InviteFields({
  email,
  setEmail,
  error,
  busy,
  onClose,
}: {
  email: string;
  setEmail: (email: string) => void;
  error: string;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <label className="shell-field">
        <span>Email address</span>
        <input
          autoFocus
          type="email"
          value={email}
          placeholder="teammate@company.com"
          onChange={event => setEmail(event.target.value)}
        />
      </label>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <button
          type="button"
          className="shell-button shell-button--ghost"
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="shell-button shell-button--primary"
          disabled={busy || !email.trim()}
        >
          {busy ? "Sending…" : "Send invite"}
        </button>
      </div>
    </>
  );
}

const useInviteState = (
  onClose: () => void,
  onSubmit: (email: string) => Promise<string | null>,
) => {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const submit = () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit(email.trim()).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return { email, setEmail, error, busy, submit };
};

export function InviteDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (email: string) => Promise<string | null>;
}) {
  const form = useInviteState(onClose, onSubmit);
  return (
    <div
      className="shell-modal-backdrop"
      onPointerDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="shell-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Invite teammate"
        onSubmit={event => {
          event.preventDefault();
          form.submit();
        }}
      >
        <InviteHeader onClose={onClose} />
        <InviteFields
          email={form.email}
          setEmail={form.setEmail}
          error={form.error}
          busy={form.busy}
          onClose={onClose}
        />
      </form>
    </div>
  );
}
