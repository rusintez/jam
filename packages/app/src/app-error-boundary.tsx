import * as React from "react";

type IAppErrorBoundaryProps = { children: React.ReactNode };
type IAppErrorBoundaryState = { failed: boolean };

const RELOAD_KEY = "uikit-app-chunk-reload";

const isChunkFailure = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/i.test(
    error.message,
  );

export const reloadForChunkFailure = () => {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (last && Date.now() - last < 10_000) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
};

export class AppErrorBoundary extends React.Component<
  IAppErrorBoundaryProps,
  IAppErrorBoundaryState
> {
  state: IAppErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): IAppErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("App render failed", error);
    if (isChunkFailure(error)) reloadForChunkFailure();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          display: "grid",
          minHeight: "100vh",
          placeItems: "center",
          padding: 24,
          color: "#3f3a33",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <p>This page failed to load.</p>
          <button
            type="button"
            autoFocus
            onClick={() => window.location.reload()}
            style={{
              padding: "8px 14px",
              border: "1px solid #cfc8b9",
              borderRadius: 8,
              background: "#fff",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
