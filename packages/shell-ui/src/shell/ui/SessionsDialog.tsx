import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import type { IUserSession } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const dateText = (timestamp: number | null | undefined) => {
  if (!timestamp) return "";
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return "";
  }
};

function SessionsHeader({ onClose }: { onClose: () => void }) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          Devices &amp; sessions
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Review active sign-ins and revoke devices you no longer use.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close sessions" onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function SessionRow({
  session,
  busy,
  onRevoke,
}: {
  session: IUserSession;
  busy: boolean;
  onRevoke: () => void;
}) {
  return (
    <div className="shell-resource-thread-row">
      <div>
        <strong>{session.device}</strong>
        <span className="shell-session-meta">
          Signed in {dateText(session.createdAt)} · expires{" "}
          {dateText(session.expiresAt)}
        </span>
      </div>
      {session.current ? (
        <span className="shell-pill">Current</span>
      ) : (
        <Button disabled={busy} onClick={onRevoke}>
          {busy ? "Revoking…" : "Revoke"}
        </Button>
      )}
    </div>
  );
}

const useSessions = (transport: IShellTransport) => {
  const [sessions, setSessions] = React.useState<IUserSession[] | null>(null);
  const [error, setError] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const available = Boolean(transport.listSessions);
  const load = React.useCallback(() => {
    if (!transport.listSessions) return;
    return transport
      .listSessions()
      .then(next => setSessions(next.sessions))
      .catch(cause => setError(errorText(cause)));
  }, [transport]);
  React.useEffect(() => {
    void load();
  }, [load]);
  const revoke = (sessionId: string) => {
    if (busyId || !transport.revokeSession) return;
    setBusyId(sessionId);
    setError("");
    void transport
      .revokeSession(sessionId)
      .then(() =>
        setSessions(current =>
          current ? current.filter(item => item.id !== sessionId) : current,
        ),
      )
      .catch(cause => setError(errorText(cause)))
      .finally(() => setBusyId(null));
  };
  const revokeOthers = () => {
    if (busyId || !transport.revokeOtherSessions) return;
    setBusyId("others");
    setError("");
    void transport
      .revokeOtherSessions()
      .then(() => load())
      .catch(cause => setError(errorText(cause)))
      .finally(() => setBusyId(null));
  };
  return {
    sessions,
    error: available ? error : "Sessions are unavailable",
    busyId,
    revoke,
    revokeOthers,
  };
};

function SessionsList({
  sessions,
  busyId,
  onRevoke,
  onRevokeOthers,
}: {
  sessions: IUserSession[];
  busyId: string | null;
  onRevoke: (sessionId: string) => void;
  onRevokeOthers: () => void;
}) {
  const otherCount = sessions.filter(session => !session.current).length;
  return (
    <>
      <div className="shell-resource-thread-list">
        {sessions.map(session => (
          <SessionRow
            key={session.id}
            session={session}
            busy={busyId === session.id}
            onRevoke={() => onRevoke(session.id)}
          />
        ))}
      </div>
      <div className="shell-modal-actions">
        <span />
        <Button
          disabled={Boolean(busyId) || otherCount === 0}
          onClick={onRevokeOthers}
        >
          {busyId === "others" ? "Signing out…" : "Sign out other devices"}
        </Button>
      </div>
    </>
  );
}

export function SessionsDialog({
  transport,
  onClose,
}: {
  transport: IShellTransport;
  onClose: () => void;
}) {
  const sessions = useSessions(transport);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-resource-dialog">
        <SessionsHeader onClose={onClose} />
        {sessions.error ? (
          <p className="shell-form-error" role="alert">
            {sessions.error}
          </p>
        ) : null}
        {!sessions.sessions && !sessions.error ? (
          <p className="shell-settings-note">Loading sessions…</p>
        ) : null}
        {sessions.sessions ? (
          <SessionsList
            sessions={sessions.sessions}
            busyId={sessions.busyId}
            onRevoke={sessions.revoke}
            onRevokeOthers={sessions.revokeOthers}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
