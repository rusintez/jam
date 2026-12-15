import * as React from "react";
import { createRoot } from "react-dom/client";
import { AppErrorBoundary, reloadForChunkFailure } from "./app-error-boundary";

const DocsPage = React.lazy(() =>
  import("./docs").then(module => ({ default: module.DocsPage })),
);
const LoginPage = React.lazy(() =>
  import("./login").then(module => ({ default: module.LoginPage })),
);
const BoardPage = React.lazy(() => import("./board-page"));

window.addEventListener("vite:preloadError", event => {
  event.preventDefault();
  reloadForChunkFailure();
});

const rawPath = window.location.pathname.replace(/\/+$/, "");
const path = rawPath === "/docs" ? "/" : rawPath;
if (rawPath === "/docs") {
  window.history.replaceState(
    null,
    "",
    `/${window.location.search}${window.location.hash}`,
  );
}
const boardMatch = /^\/board(?:\/([^/]+))?$/.exec(path);
const docId = boardMatch?.[1] ? decodeURIComponent(boardMatch[1]) : undefined;
const newBoard = path === "/board/new";
const kitchenSink = path === "/board/kitchen-sink";

const route = newBoard ? (
  <BoardPage newBoard />
) : kitchenSink ? (
  <BoardPage newBoard={false} kitchenSink />
) : boardMatch ? (
  <BoardPage docId={docId} newBoard={false} />
) : path === "/login" ? (
  <LoginPage />
) : (
  <DocsPage />
);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <React.Suspense
        fallback={
          <div
            style={{ padding: 24, color: "#6b6457", fontFamily: "system-ui" }}
          >
            Loading…
          </div>
        }
      >
        {route}
      </React.Suspense>
    </AppErrorBoundary>
  </React.StrictMode>,
);
