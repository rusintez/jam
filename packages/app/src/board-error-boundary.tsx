import * as React from "react";

type IBoardErrorBoundaryProps = { children: React.ReactNode };
type IBoardErrorBoundaryState = { failed: boolean };

export class BoardErrorBoundary extends React.Component<
  IBoardErrorBoundaryProps,
  IBoardErrorBoundaryState
> {
  state: IBoardErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): IBoardErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Board render failed", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-notice" role="alert">
        The board hit an unexpected error.
        <button
          type="button"
          autoFocus
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
}
