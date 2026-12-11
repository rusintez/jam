import * as React from "react";

type IAgentBoundaryProps = {
  children: React.ReactNode;
  onClose?: () => void;
};
type IAgentBoundaryState = { failed: boolean };

export class AgentErrorBoundary extends React.Component<
  IAgentBoundaryProps,
  IAgentBoundaryState
> {
  state: IAgentBoundaryState = { failed: false };

  static getDerivedStateFromError(): IAgentBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Agent panel failed", error);
  }

  private close = () => {
    this.setState({ failed: false });
    this.props.onClose?.();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <aside
        className="board-agent-pane board-agent-crash"
        role="alert"
        aria-label="Board agent unavailable"
      >
        <p>The agent panel hit an unexpected error.</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          Retry
        </button>
      </aside>
    );
  }
}
