import * as React from "react";
import type { ISite } from "@uikit/shell-api/contracts";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  Trash2Icon,
} from "lucide-react";
import type { IShellTransport } from "../transport/types";

const hostOf = (site: ISite) => {
  try {
    return new URL(site.url).host;
  } catch {
    return site.url;
  }
};

function SiteActions({
  busy,
  copied,
  title,
  onCopy,
  onRemove,
}: {
  busy: boolean;
  copied: boolean;
  title: string;
  onCopy: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="shell-site-actions">
      <button
        type="button"
        className="shell-site-action"
        onClick={onCopy}
        aria-label={`Copy URL for ${title}`}
      >
        {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
        {copied ? "Copied" : "Copy URL"}
      </button>
      <button
        type="button"
        className="shell-site-action"
        disabled={busy}
        onClick={onRemove}
        aria-label={`Remove ${title}`}
      >
        <Trash2Icon size={13} />
        Remove
      </button>
    </div>
  );
}

function SiteCard({
  site,
  busy,
  copied,
  onCopy,
  onRemove,
}: {
  site: ISite;
  busy: boolean;
  copied: boolean;
  onCopy: () => void;
  onRemove: () => void;
}) {
  return (
    <article className="shell-library-card shell-site-card">
      <span className="shell-library-glyph" aria-hidden="true">
        <GlobeIcon size={16} />
      </span>
      <strong>{site.title}</strong>
      <a
        className="shell-site-url"
        href={site.url}
        target="_blank"
        rel="noreferrer"
      >
        {hostOf(site)}
        <ExternalLinkIcon size={12} aria-hidden="true" />
      </a>
      <span className="shell-site-meta">
        Port {site.port}
        {site.threadTitle ? ` · ${site.threadTitle}` : ""}
      </span>
      <SiteActions
        busy={busy}
        copied={copied}
        title={site.title}
        onCopy={onCopy}
        onRemove={onRemove}
      />
    </article>
  );
}

const useSiteActions = (transport: IShellTransport, onRefresh: () => void) => {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const copy = (site: ISite) => {
    void navigator.clipboard?.writeText(site.url).then(() => {
      setCopiedId(site.id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  };
  const remove = (site: ISite) => {
    if (!transport.deleteSite || busyId) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Remove site ${hostOf(site)}? The server in the sandbox keeps running.`,
      )
    ) {
      return;
    }
    setBusyId(site.id);
    void transport
      .deleteSite(site.id)
      .then(() => onRefresh())
      .finally(() => setBusyId(null));
  };
  return { busyId, copiedId, copy, remove };
};

export function SitesCategoryView({
  sites,
  loading,
  transport,
  onRefresh,
}: {
  sites: ISite[] | null;
  loading: boolean;
  transport: IShellTransport;
  onRefresh: () => void;
}) {
  const actions = useSiteActions(transport, onRefresh);
  if (loading || sites === null) {
    return <p className="shell-library-empty">Loading sites…</p>;
  }
  if (sites.length === 0) {
    return (
      <p className="shell-library-empty">
        No sites yet. In a thread, ask Astra to start an app in the sandbox and
        call <code>expose_port</code> to publish it at a public subdomain.
      </p>
    );
  }
  return (
    <div className="shell-library-grid">
      {sites.map(site => (
        <SiteCard
          key={site.id}
          site={site}
          busy={actions.busyId === site.id}
          copied={actions.copiedId === site.id}
          onCopy={() => actions.copy(site)}
          onRemove={() => actions.remove(site)}
        />
      ))}
    </div>
  );
}
