/* oxlint-disable react/iframe-missing-sandbox */
import * as React from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import type { IWorkspaceDesktopState } from "@uikit/shell-api/contracts";
import { ExternalLinkIcon, MonitorIcon, RefreshCwIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not connect desktop";

const idleState = (): IWorkspaceDesktopState => ({
  status: "provisioning",
  logTail: "",
  error: null,
});

type IPollContext = {
  transport: IShellTransport;
  workspaceId: string;
  sandboxId: string;
  isAlive: () => boolean;
  onState: (state: IWorkspaceDesktopState) => void;
  onUrl: (url: string) => void;
};

const pollDesktop = (
  ctx: IPollContext,
  retry: boolean,
  schedule: (next: () => void) => void,
) => {
  const ensure = ctx.transport.ensureWorkspaceDesktop!;
  const createSession = ctx.transport.createWorkspaceDesktopSession!;
  void ensure(ctx.workspaceId, ctx.sandboxId, retry)
    .then(async next => {
      if (!ctx.isAlive()) return;
      ctx.onState(next);
      if (next.status === "provisioning") {
        schedule(() => pollDesktop(ctx, false, schedule));
        return;
      }
      if (next.status !== "ready") return;
      try {
        const session = await createSession(ctx.workspaceId, ctx.sandboxId);
        if (ctx.isAlive()) ctx.onUrl(session.url);
      } catch (error) {
        if (ctx.isAlive()) {
          ctx.onState({
            status: "error",
            logTail: next.logTail,
            error: errorText(error),
          });
        }
      }
    })
    .catch(error => {
      if (ctx.isAlive()) {
        ctx.onState({ status: "error", logTail: "", error: errorText(error) });
      }
    });
};

const useDesktop = (
  transport: IShellTransport | undefined,
  workspaceId: string,
  sandboxId: string,
) => {
  const [state, setState] = React.useState<IWorkspaceDesktopState>(idleState);
  const [url, setUrl] = React.useState<string | null>(null);
  const [retryKey, setRetryKey] = React.useState(0);

  React.useEffect(() => {
    if (
      !transport?.ensureWorkspaceDesktop ||
      !transport.createWorkspaceDesktopSession
    ) {
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (next: () => void) => {
      timer = setTimeout(next, 3000);
    };
    pollDesktop(
      {
        transport,
        workspaceId,
        sandboxId,
        isAlive: () => alive,
        onState: setState,
        onUrl: setUrl,
      },
      retryKey > 0,
      schedule,
    );
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [transport, workspaceId, sandboxId, retryKey]);

  const retry = () => {
    setUrl(null);
    setState(idleState());
    setRetryKey(current => current + 1);
  };
  return { state, url, retry };
};

function DesktopLog({ log }: { log: string }) {
  if (!log.trim()) return null;
  return (
    <pre className="shell-desktop-log" aria-label="Desktop setup log">
      {log}
    </pre>
  );
}

function ReadyDesktop({ url }: { url: string }) {
  return (
    <>
      <div className="shell-desktop-toolbar">
        <span>KasmVNC desktop</span>
        <a href={url} target="_blank" rel="noreferrer">
          Open in new tab
          <ExternalLinkIcon size={12} aria-hidden="true" />
        </a>
      </div>
      <iframe
        className="shell-workspace-desktop-frame"
        src={url}
        title="Workspace desktop"
        allow="clipboard-read; clipboard-write; fullscreen"
        allowFullScreen
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals allow-pointer-lock allow-presentation"
      />
    </>
  );
}

function DesktopPending({
  state,
  onRetry,
}: {
  state: IWorkspaceDesktopState;
  onRetry: () => void;
}) {
  if (state.status === "error") {
    return (
      <div className="shell-desktop-pending">
        <strong>Desktop could not start</strong>
        <p>{state.error ?? "Check the setup log below."}</p>
        <DesktopLog log={state.logTail} />
        <Button onClick={onRetry}>
          <RefreshCwIcon size={14} aria-hidden="true" />
          Retry desktop setup
        </Button>
      </div>
    );
  }
  return (
    <div className="shell-desktop-pending">
      <span className="shell-spinner" aria-hidden="true" />
      <strong>
        <Shimmer>Preparing workspace desktop…</Shimmer>
      </strong>
      <p>
        First launch installs KasmVNC, Chrome, and the desktop session. This can
        take a few minutes.
      </p>
      <DesktopLog log={state.logTail} />
    </div>
  );
}

export function WorkspaceDesktopPanel({
  transport,
  workspaceId,
  sandboxId,
}: {
  transport?: IShellTransport;
  workspaceId: string;
  sandboxId: string;
}) {
  const { state, url, retry } = useDesktop(transport, workspaceId, sandboxId);
  return (
    <section className="shell-workspace-panel shell-workspace-desktop-panel">
      <div className="shell-workspace-panel-head">
        <h2>
          <MonitorIcon size={15} aria-hidden="true" />
          Desktop
        </h2>
        <span>{state.status}</span>
      </div>
      {state.status === "ready" && url ? (
        <ReadyDesktop url={url} />
      ) : (
        <DesktopPending state={state} onRetry={retry} />
      )}
    </section>
  );
}
