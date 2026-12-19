import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { IUserSession } from "@uikit/shell-api/contracts";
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

function SessionsHeader() {
  return (
    <DialogHeader>
      <DialogTitle>Devices &amp; sessions</DialogTitle>
      <DialogDescription>
        Review active sign-ins and revoke devices you no longer use.
      </DialogDescription>
    </DialogHeader>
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
    <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="truncate text-sm font-medium">
          {session.device}
        </strong>
        <span className="text-xs text-muted-foreground">
          Signed in {dateText(session.createdAt)} · expires{" "}
          {dateText(session.expiresAt)}
        </span>
      </div>
      {session.current ? (
        <Badge variant="secondary">Current</Badge>
      ) : (
        <Button variant="outline" disabled={busy} onClick={onRevoke}>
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
      <ScrollArea className="max-h-60">
        <div className="flex flex-col gap-2 pr-3">
          {sessions.map(session => (
            <SessionRow
              key={session.id}
              session={session}
              busy={busyId === session.id}
              onRevoke={() => onRevoke(session.id)}
            />
          ))}
        </div>
      </ScrollArea>
      <DialogFooter className="shell-sessions-footer">
        <Button
          variant="outline"
          disabled={Boolean(busyId) || otherCount === 0}
          onClick={onRevokeOthers}
        >
          {busyId === "others" ? "Signing out…" : "Sign out other devices"}
        </Button>
      </DialogFooter>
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
      <DialogContent className="shell-dialog shell-resource-dialog">
        <SessionsHeader />
        {sessions.error ? (
          <p className="text-xs text-destructive" role="alert">
            {sessions.error}
          </p>
        ) : null}
        {!sessions.sessions && !sessions.error ? (
          <p className="text-sm text-muted-foreground">Loading sessions…</p>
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
