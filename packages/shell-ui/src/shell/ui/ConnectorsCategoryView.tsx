import * as React from "react";
import { useLocation } from "react-router-dom";
import type {
  IGoogleConnectStatus,
  IMicrosoftConnectStatus,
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

type IConnectorProvider = "google" | "microsoft";

type IConnectorView = {
  configured: boolean;
  connected: boolean;
  email: string | null;
  needsReconnect: boolean;
  lastError: string | null;
  capabilities: string;
};

const googleView = (status: IGoogleConnectStatus): IConnectorView => ({
  configured: status.configured,
  connected: status.connected,
  email: status.googleEmail,
  needsReconnect: status.needsReconnect,
  lastError: status.lastError,
  capabilities: [
    [status.capabilities.gmailLabels, "Gmail labels"],
    [status.capabilities.gmailSend, "Gmail send"],
    [status.capabilities.calendarAppCreated, "App calendars"],
    [status.capabilities.calendarPublicEvents, "Public calendar events"],
    [status.capabilities.driveFile, "Drive app files"],
    [status.capabilities.docs, "Docs"],
    [status.capabilities.sheets, "Sheets"],
    [status.capabilities.slides, "Slides"],
    [status.capabilities.meetSpaceSettings, "Meet settings"],
  ]
    .filter(([enabled]) => enabled)
    .map(([, label]) => label)
    .join(" · "),
});

const microsoftView = (status: IMicrosoftConnectStatus): IConnectorView => ({
  configured: status.configured,
  connected: status.connected,
  email: status.microsoftEmail,
  needsReconnect: status.needsReconnect,
  lastError: status.lastError,
  capabilities: [
    [status.capabilities.mailRead, "Outlook mail"],
    [status.capabilities.mailSend, "Outlook send"],
    [status.capabilities.mailDrafts, "Outlook drafts"],
    [status.capabilities.calendar, "Outlook calendars"],
    [status.capabilities.drive, "OneDrive files"],
    [status.capabilities.docs, "Word docs"],
  ]
    .filter(([enabled]) => enabled)
    .map(([, label]) => label)
    .join(" · "),
});

const connectErrorText = (provider: IConnectorProvider, code: string) => {
  const label = provider === "google" ? "Google Workspace" : "Microsoft 365";
  if (code === "unconfigured") {
    return `${label} connector is not configured on this server.`;
  }
  if (code === "forbidden") {
    return `Only the workspace principal can connect ${label}.`;
  }
  if (code === "oauth_state") return `${label} connection expired. Try again.`;
  return `Could not connect ${label}. Try again.`;
};

const loadConnector = (
  provider: IConnectorProvider,
  transport: IShellTransport,
  workspaceId: string,
) =>
  provider === "google"
    ? transport.getGoogleConnection?.(workspaceId).then(googleView)
    : transport.getMicrosoftConnection?.(workspaceId).then(microsoftView);

const disconnectConnector = async (
  provider: IConnectorProvider,
  transport: IShellTransport,
  workspaceId: string,
) => {
  if (provider === "google") {
    const response = await transport.disconnectGoogle?.(workspaceId);
    return response ? googleView(response) : null;
  }
  const response = await transport.disconnectMicrosoft?.(workspaceId);
  return response ? microsoftView(response) : null;
};

const connectorError = (
  error: unknown,
  action: "load" | "disconnect",
  provider: IConnectorProvider,
) =>
  error instanceof Error
    ? error.message
    : `Could not ${action} ${provider === "google" ? "Google" : "Microsoft"} connection`;

const useConnector = (
  provider: IConnectorProvider,
  transport: IShellTransport,
  workspaceId: string,
) => {
  const [status, setStatus] = React.useState<IConnectorView | null>(null);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    const request = loadConnector(provider, transport, workspaceId);
    if (!request) return;
    request
      .then(nextStatus => {
        if (alive) {
          setStatus(nextStatus);
          setError("");
        }
      })
      .catch(nextError => {
        if (alive) setError(connectorError(nextError, "load", provider));
      });
    return () => {
      alive = false;
    };
  }, [provider, transport, workspaceId]);
  const disconnect = async () => {
    setBusy(true);
    try {
      const nextStatus = await disconnectConnector(
        provider,
        transport,
        workspaceId,
      );
      if (nextStatus) setStatus(nextStatus);
      setError("");
    } catch (nextError) {
      setError(connectorError(nextError, "disconnect", provider));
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
  provider,
}: {
  queryError: string | null;
  connectedNotice: boolean;
  error: string;
  provider: IConnectorProvider;
}) {
  const label = provider === "google" ? "Google Workspace" : "Microsoft 365";
  return (
    <>
      {connectedNotice ? (
        <span className="shell-site-meta">{label} connected.</span>
      ) : null}
      {queryError ? (
        <span className="shell-site-meta" role="alert">
          {connectErrorText(provider, queryError)}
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

const connectionSummaryText = (status: IConnectorView, label: string) => {
  if (!status.configured) return "Not configured on this server";
  if (status.connected) {
    return `Connected as ${status.email ?? `${label} account`}`;
  }
  return status.needsReconnect ? "Reconnect required" : "Not connected";
};

function ConnectDetails({
  status,
  provider,
}: {
  status: IConnectorView | null;
  provider: IConnectorProvider;
}) {
  if (!status) return null;
  const label = provider === "google" ? "Google" : "Microsoft";
  return (
    <>
      <span className="shell-site-meta">
        {connectionSummaryText(status, label)}
      </span>
      {status.connected && status.capabilities ? (
        <span className="shell-site-meta">{status.capabilities}</span>
      ) : null}
      {status.lastError ? (
        <span className="shell-site-meta">{status.lastError}</span>
      ) : null}
      {status.connected ? (
        <span className="shell-site-meta">
          {provider === "google"
            ? "Gmail labels and sending, app-created calendars and public events, per-file Drive/Docs/Sheets/Slides, and Meet space settings. No inbox reading or drafts, Contacts, or whole-Drive browsing."
            : "Outlook mail, drafts, and sending, Outlook calendars and events with Teams links, and OneDrive files and Word documents. Delegated access covers the signed-in Microsoft account only; sends and deletes need approval."}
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
  provider,
}: {
  status: IConnectorView;
  busy: boolean;
  startHref: string;
  onDisconnect: () => void;
  provider: IConnectorProvider;
}) {
  const label = provider === "google" ? "Google" : "Microsoft 365";
  return (
    <div className="shell-site-actions">
      {status.configured ? (
        <a className="shell-site-action" href={startHref}>
          <ExternalLinkIcon size={13} />
          {status.connected ? "Reconnect" : `Connect ${label}`}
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

const connectorMeta = (provider: IConnectorProvider) => ({
  title: provider === "google" ? "Google Workspace" : "Microsoft 365",
  connectedParam:
    provider === "google" ? "google_connected" : "microsoft_connected",
  errorParam:
    provider === "google" ? "connect_error" : "microsoft_connect_error",
});

function ConnectCardBody({
  provider,
  status,
  error,
  busy,
  startHref,
  queryError,
  connectedNotice,
  onDisconnect,
}: {
  provider: IConnectorProvider;
  status: IConnectorView | null;
  error: string;
  busy: boolean;
  startHref: string;
  queryError: string | null;
  connectedNotice: boolean;
  onDisconnect: () => void;
}) {
  return (
    <article className="shell-library-card shell-site-card">
      <span className="shell-library-glyph" aria-hidden="true">
        <PlugIcon size={16} />
      </span>
      <strong>{connectorMeta(provider).title}</strong>
      <ConnectDetails status={status} provider={provider} />
      <ConnectNotices
        queryError={queryError}
        connectedNotice={connectedNotice}
        error={error}
        provider={provider}
      />
      {status ? (
        <ConnectActions
          status={status}
          busy={busy}
          startHref={startHref}
          onDisconnect={onDisconnect}
          provider={provider}
        />
      ) : null}
    </article>
  );
}

function ConnectorCard({
  workspaceId,
  transport,
  provider,
}: {
  workspaceId: string;
  transport: IShellTransport;
  provider: IConnectorProvider;
}) {
  const location = useLocation();
  const { status, error, busy, disconnect } = useConnector(
    provider,
    transport,
    workspaceId,
  );
  const meta = connectorMeta(provider);
  const params = new URLSearchParams(location.search);
  const next = `${accountLibraryPath(workspaceId)}?category=connectors`;
  const startHref = `/api/shell/connect/${provider}/start?workspaceId=${encodeURIComponent(workspaceId)}&next=${encodeURIComponent(next)}`;
  const available =
    provider === "google"
      ? Boolean(transport.getGoogleConnection)
      : Boolean(transport.getMicrosoftConnection);
  if (!available) {
    return (
      <p className="shell-library-empty">
        {meta.title} connector is not available in this client.
      </p>
    );
  }
  if (!status && !error) {
    return <p className="shell-library-empty">Loading connectors…</p>;
  }
  return (
    <ConnectCardBody
      provider={provider}
      status={status}
      error={error}
      busy={busy}
      startHref={startHref}
      queryError={params.get(meta.errorParam)}
      connectedNotice={params.get("connect") === meta.connectedParam}
      onDisconnect={() => void disconnect()}
    />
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
  const location = useLocation();
  const initialSelectedId = React.useMemo(
    () => new URLSearchParams(location.search).get("resource"),
    [location.search],
  );
  const connectorResources = (home.resources ?? []).filter(
    resource => resource.kind === "connector",
  );
  return (
    <>
      <div className="shell-library-grid">
        <ConnectorCard
          workspaceId={home.workspace.id}
          transport={transport}
          provider="google"
        />
        <ConnectorCard
          workspaceId={home.workspace.id}
          transport={transport}
          provider="microsoft"
        />
      </div>
      {connectorResources.length > 0 ? (
        <LibraryResourceCategoryView
          category={CONNECT_CATEGORY}
          home={home}
          transport={transport}
          initialSelectedId={initialSelectedId}
          onEvent={onEvent}
        />
      ) : null}
    </>
  );
}
