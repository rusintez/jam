import * as React from "react";
import { useLocation } from "react-router-dom";
import type {
  IGoogleConnectStatus,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { ExternalLinkIcon, PlugIcon, Trash2Icon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { accountLibraryPath } from "../engine/routes";
import { LIBRARY_CATEGORIES } from "./LibraryCategories";
import { LibraryResourceCategoryView } from "./LibraryResourceCategoryView";

const CONNECT_CATEGORY = LIBRARY_CATEGORIES.find(
  item => item.key === "connectors",
)!;

const connectErrorText = (code: string) => {
  if (code === "unconfigured") {
    return "Google Workspace connector is not configured on this server.";
  }
  if (code === "forbidden")
    return "Only the workspace principal can connect Google.";
  if (code === "oauth_state") return "Google connection expired. Try again.";
  return "Could not connect Google Workspace. Try again.";
};

const capabilitySummary = (status: IGoogleConnectStatus) => {
  const labels: Array<[boolean, string]> = [
    [status.capabilities.gmailLabels, "Gmail labels"],
    [status.capabilities.gmailSend, "Gmail send"],
    [status.capabilities.calendarAppCreated, "App calendars"],
    [status.capabilities.calendarPublicEvents, "Public calendar events"],
    [status.capabilities.driveFile, "Drive app files"],
    [status.capabilities.docs, "Docs"],
    [status.capabilities.sheets, "Sheets"],
    [status.capabilities.slides, "Slides"],
    [status.capabilities.meetSpaceSettings, "Meet settings"],
  ];
  return labels
    .filter(([enabled]) => enabled)
    .map(([, label]) => label)
    .join(" · ");
};

const useGoogleConnection = (
  transport: IShellTransport,
  workspaceId: string,
) => {
  const [status, setStatus] = React.useState<IGoogleConnectStatus | null>(null);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    const request = transport.getGoogleConnection?.(workspaceId);
    if (!request) return;
    request
      .then(next => {
        if (!alive) return;
        setStatus(next);
        setError("");
      })
      .catch(nextError => {
        if (!alive) return;
        setError(
          nextError instanceof Error
            ? nextError.message
            : "Could not load Google connection",
        );
      });
    return () => {
      alive = false;
    };
  }, [transport, workspaceId]);
  const disconnect = async () => {
    if (!transport.disconnectGoogle) return;
    setBusy(true);
    try {
      setStatus(await transport.disconnectGoogle(workspaceId));
      setError("");
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Could not disconnect Google",
      );
    } finally {
      setBusy(false);
    }
  };
  return { status, error, busy, disconnect };
};

function ConnectNotices({
  queryError,
  connectedNotice,
  error,
}: {
  queryError: string | null;
  connectedNotice: boolean;
  error: string;
}) {
  return (
    <>
      {connectedNotice ? (
        <span className="shell-site-meta">Google Workspace connected.</span>
      ) : null}
      {queryError ? (
        <span className="shell-site-meta" role="alert">
          {connectErrorText(queryError)}
        </span>
      ) : null}
      {error ? (
        <span className="shell-form-error" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

const connectionSummaryText = (status: IGoogleConnectStatus) => {
  if (!status.configured) return "Not configured on this server";
  if (status.connected) {
    return `Connected as ${status.googleEmail ?? "Google account"}`;
  }
  return status.needsReconnect ? "Reconnect required" : "Not connected";
};

function ConnectDetails({ status }: { status: IGoogleConnectStatus | null }) {
  if (!status) return null;
  const enabled = capabilitySummary(status);
  return (
    <>
      <span className="shell-site-meta">{connectionSummaryText(status)}</span>
      {status.connected && enabled ? (
        <span className="shell-site-meta">{enabled}</span>
      ) : null}
      {status.lastError ? (
        <span className="shell-site-meta">{status.lastError}</span>
      ) : null}
      {status.connected ? (
        <span className="shell-site-meta">
          Gmail labels and sending, app-created calendars and public events,
          per-file Drive/Docs/Sheets/Slides, and Meet space settings. No inbox
          reading or drafts, Contacts, or whole-Drive browsing.
        </span>
      ) : null}
    </>
  );
}

function ConnectActions({
  status,
  busy,
  startHref,
  onDisconnect,
}: {
  status: IGoogleConnectStatus;
  busy: boolean;
  startHref: string;
  onDisconnect: () => void;
}) {
  return (
    <div className="shell-site-actions">
      {status.configured ? (
        <a className="shell-site-action" href={startHref}>
          <ExternalLinkIcon size={13} />
          {status.connected ? "Reconnect" : "Connect Google"}
        </a>
      ) : null}
      {status.connected ? (
        <button
          type="button"
          className="shell-site-action"
          disabled={busy}
          onClick={onDisconnect}
        >
          <Trash2Icon size={13} />
          {busy ? "Disconnecting…" : "Disconnect"}
        </button>
      ) : null}
    </div>
  );
}

function GoogleConnectCard({
  workspaceId,
  transport,
}: {
  workspaceId: string;
  transport: IShellTransport;
}) {
  const location = useLocation();
  const { status, error, busy, disconnect } = useGoogleConnection(
    transport,
    workspaceId,
  );
  const params = new URLSearchParams(location.search);
  const next = `${accountLibraryPath(workspaceId)}?category=connectors`;
  const startHref = `/api/shell/connect/google/start?workspaceId=${encodeURIComponent(workspaceId)}&next=${encodeURIComponent(next)}`;
  if (!transport.getGoogleConnection) {
    return (
      <p className="shell-library-empty">
        Google connectors are not available in this client.
      </p>
    );
  }
  if (!status && !error) {
    return <p className="shell-library-empty">Loading connectors…</p>;
  }
  return (
    <div className="shell-library-grid">
      <article className="shell-library-card shell-site-card">
        <span className="shell-library-glyph" aria-hidden="true">
          <PlugIcon size={16} />
        </span>
        <strong>Google Workspace</strong>
        <ConnectDetails status={status} />
        <ConnectNotices
          queryError={params.get("connect_error")}
          connectedNotice={params.get("connect") === "google_connected"}
          error={error}
        />
        {status ? (
          <ConnectActions
            status={status}
            busy={busy}
            startHref={startHref}
            onDisconnect={() => void disconnect()}
          />
        ) : null}
      </article>
    </div>
  );
}

export function ConnectorsCategoryView({
  home,
  transport,
  onEvent,
}: {
  home: IWorkspaceHome;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
}) {
  const connectorResources = (home.resources ?? []).filter(
    resource => resource.kind === "connector",
  );
  return (
    <>
      <GoogleConnectCard
        workspaceId={home.workspace.id}
        transport={transport}
      />
      {connectorResources.length > 0 ? (
        <LibraryResourceCategoryView
          category={CONNECT_CATEGORY}
          home={home}
          transport={transport}
          onEvent={onEvent}
        />
      ) : null}
    </>
  );
}
