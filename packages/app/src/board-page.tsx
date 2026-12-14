import * as React from "react";
import { BoardApp, createKitchenSink, withTimeout } from "@uikit/board";
import "@ui-sdk/core/layer.css";
import "@uikit/board/styles.css";
import { createCloudBoard } from "./board-cloud";
import { CloudBoard } from "./cloud-board";
import { BoardErrorBoundary } from "./board-error-boundary";

type BoardPageProps = {
  docId?: string;
  newBoard: boolean;
  kitchenSink?: boolean;
};

function NewBoard() {
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    void attempt;
    let active = true;
    void withTimeout(createCloudBoard(), 10_000)
      .then(doc => {
        if (active) window.location.replace(`/board/${doc.id}`);
      })
      .catch(() => {
        if (active) setError("Could not create a cloud board.");
      });
    return () => {
      active = false;
    };
    // attempt is a deliberate retry trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [attempt]);
  if (!error) {
    return (
      <div className="app-notice" role="status">
        Creating board…
      </div>
    );
  }
  return (
    <div className="app-notice" role="alert">
      {error}
      <button
        type="button"
        onClick={() => {
          setError("");
          setAttempt(value => value + 1);
        }}
      >
        Retry
      </button>
    </div>
  );
}

export default function BoardPage({
  docId,
  newBoard,
  kitchenSink = false,
}: BoardPageProps) {
  if (newBoard) return <NewBoard />;
  return docId ? (
    <CloudBoard key={docId} docId={docId} />
  ) : (
    <BoardErrorBoundary>
      <BoardApp
        initialSnapshot={kitchenSink ? createKitchenSink() : undefined}
      />
    </BoardErrorBoundary>
  );
}
