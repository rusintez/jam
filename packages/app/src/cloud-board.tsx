import * as React from "react";
import {
  BoardApp,
  timeoutSignal,
  type BoardRole,
  type BoardUser,
} from "@uikit/board";
import { boardCloud } from "./board-cloud";
import { BoardErrorBoundary } from "./board-error-boundary";

type IDocInfo = { doc: { role: BoardRole } };
type ISessionInfo = { user: BoardUser | null };

function useSessionUser() {
  const [user, setUser] = React.useState<BoardUser | null>(null);
  React.useEffect(() => {
    let active = true;
    void fetch("/api/auth/session", {
      signal: timeoutSignal(10_000),
    })
      .then(response => (response.ok ? response.json() : { user: null }))
      .then((data: ISessionInfo) => {
        if (active) setUser(data.user);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return user;
}

function useBoardRole(docId: string) {
  const [role, setRole] = React.useState<BoardRole | null>(null);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    void attempt;
    let active = true;
    void fetch(`/api/docs/${encodeURIComponent(docId)}`, {
      signal: timeoutSignal(10_000),
    })
      .then(response =>
        response.ok
          ? (response.json() as Promise<IDocInfo>)
          : Promise.reject(new Error("Board unavailable")),
      )
      .then(data => {
        if (active) setRole(data.doc.role);
      })
      .catch(() => {
        if (active) setError("This board is unavailable or private.");
      });
    return () => {
      active = false;
    };
    // attempt is a deliberate retry trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [docId, attempt]);
  const retry = () => {
    setError("");
    setAttempt(value => value + 1);
  };
  return { role, error, retry };
}

function BoardAccessError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="app-notice" role="alert">
      {message}
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

export function CloudBoard({ docId }: { docId: string }) {
  const user = useSessionUser();
  const { role, error, retry } = useBoardRole(docId);
  if (error) return <BoardAccessError message={error} onRetry={retry} />;
  if (!role) return <div className="app-notice">Loading board…</div>;
  return (
    <BoardErrorBoundary>
      <BoardApp docId={docId} cloud={boardCloud} role={role} user={user} />
    </BoardErrorBoundary>
  );
}
