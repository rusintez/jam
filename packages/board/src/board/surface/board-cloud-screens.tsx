import * as React from "react";
import type { IBoardSurface } from "./use-board-surface";

type IBoardCloudScreensProps = { board: IBoardSurface };

const CloudLoadingScreen = ({ board }: IBoardCloudScreensProps) => {
  const { cloudSync, cloud, docId } = board;
  if (cloudSync.cloudLoaded || !cloud || !docId) return null;
  return (
    <div
      className="board-cloud-screen"
      role="status"
      aria-live="polite"
      aria-busy={cloudSync.cloudStatus !== "error"}
    >
      <div className="board-cloud-screen-card">
        <span>
          {cloudSync.cloudStatus === "error"
            ? "Cloud sync unavailable"
            : "Loading board…"}
        </span>
        {cloudSync.cloudStatus === "error" ? (
          <button
            type="button"
            aria-label="Retry loading board"
            onClick={cloudSync.retryLoad}
          >
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
};

const CloudErrorNote = ({ board }: IBoardCloudScreensProps) => {
  const { cloudSync } = board;
  if (!cloudSync.cloudLoaded || cloudSync.cloudStatus !== "error") return null;
  return (
    <div className="board-cloud-note board-cloud-note--error" role="alert">
      <span>
        {cloudSync.cloudConflict
          ? "Board changed elsewhere. Reload before continuing."
          : "Cloud sync unavailable"}
      </span>
      {cloudSync.cloudConflict ? (
        <button
          type="button"
          aria-label="Reload board"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      ) : (
        <button
          type="button"
          aria-label="Retry cloud sync"
          onClick={cloudSync.retrySave}
        >
          Retry
        </button>
      )}
    </div>
  );
};

const EmptyState = ({ board }: IBoardCloudScreensProps) => {
  if (board.derived.hasObjects || board.ui.chromeHidden) return null;
  return (
    <div className="board-empty">
      <strong>{board.readOnly ? "View only" : "Start with a sticky"}</strong>
      <span>
        {board.readOnly
          ? "Ask the owner for edit access."
          : "Press S, or pick a tool from the toolbar."}
      </span>
    </div>
  );
};

export function BoardCloudScreens({ board }: IBoardCloudScreensProps) {
  return (
    <>
      <CloudLoadingScreen board={board} />
      <CloudErrorNote board={board} />
      <EmptyState board={board} />
    </>
  );
}
