import * as React from "react";
import type { ISite } from "@uikit/shell-api/contracts";
import {
  ArchiveIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  PencilIcon,
} from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { ArchiveSiteDialog, EditSiteDialog } from "./SiteDialogs";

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
  onEdit,
  onArchive,
}: {
  busy: boolean;
  copied: boolean;
  title: string;
  onCopy: () => void;
  onEdit: () => void;
  onArchive: () => void;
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
        onClick={onEdit}
        aria-label={`Edit ${title}`}
      >
        <PencilIcon size={13} />
        Edit
      </button>
      <button
        type="button"
        className="shell-site-action"
        disabled={busy}
        onClick={onArchive}
        aria-label={`Archive ${title}`}
      >
        <ArchiveIcon size={13} />
        Archive
      </button>
    </div>
  );
}

function SiteCard({
  site,
  busy,
  copied,
  onCopy,
  onEdit,
  onArchive,
}: {
  site: ISite;
  busy: boolean;
  copied: boolean;
  onCopy: () => void;
  onEdit: () => void;
  onArchive: () => void;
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
        onEdit={onEdit}
        onArchive={onArchive}
      />
    </article>
  );
}

const useSiteActions = () => {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const copy = (site: ISite) => {
    void navigator.clipboard?.writeText(site.url).then(() => {
      setCopiedId(site.id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  };
  return { copiedId, copy };
};

function SiteDialogsHost({
  editing,
  archiving,
  transport,
  onEditing,
  onArchiving,
  onRefresh,
}: {
  editing: ISite | null;
  archiving: ISite | null;
  transport: IShellTransport;
  onEditing: (site: ISite | null) => void;
  onArchiving: (site: ISite | null) => void;
  onRefresh: () => void;
}) {
  return (
    <>
      {editing ? (
        <EditSiteDialog
          site={editing}
          transport={transport}
          onClose={() => onEditing(null)}
          onSaved={() => {
            onEditing(null);
            onRefresh();
          }}
        />
      ) : null}
      {archiving ? (
        <ArchiveSiteDialog
          site={archiving}
          transport={transport}
          onClose={() => onArchiving(null)}
          onArchived={() => {
            onArchiving(null);
            onRefresh();
          }}
        />
      ) : null}
    </>
  );
}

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
  const actions = useSiteActions();
  const [editing, setEditing] = React.useState<ISite | null>(null);
  const [archiving, setArchiving] = React.useState<ISite | null>(null);
  if (loading || sites === null) {
    return <p className="shell-library-empty">Loading sites…</p>;
  }
  if (sites.length === 0) {
    return (
      <p className="shell-library-empty">
        No sites yet. In a thread, ask Breezy to start an app in the sandbox and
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
          busy={archiving?.id === site.id}
          copied={actions.copiedId === site.id}
          onCopy={() => actions.copy(site)}
          onEdit={() => setEditing(site)}
          onArchive={() => setArchiving(site)}
        />
      ))}
      <SiteDialogsHost
        editing={editing}
        archiving={archiving}
        transport={transport}
        onEditing={setEditing}
        onArchiving={setArchiving}
        onRefresh={onRefresh}
      />
    </div>
  );
}
