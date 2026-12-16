import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Input } from "@ui-sdk/react/input";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import {
  ExternalLinkIcon,
  FileTextIcon,
  FolderOpenIcon,
  MessageSquareIcon,
  SearchIcon,
} from "lucide-react";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const KINDS = [
  { value: "all", label: "All" },
  { value: "site", label: "Sites" },
  { value: "design", label: "Designs" },
  { value: "doc", label: "Docs" },
  { value: "file", label: "Files" },
  { value: "other", label: "Other" },
] as const;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useDriveArtifacts = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [artifacts, setArtifacts] = React.useState<IArtifactSummary[] | null>(
    null,
  );
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!workspaceId || !transport.listWorkspaceArtifacts) return;
    transport
      .listWorkspaceArtifacts(workspaceId)
      .then(next => {
        setArtifacts(next.artifacts);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    load();
  }, [load]);
  return { artifacts, error, load };
};

const kindLabelOf = (kind: IArtifactSummary["kind"]) =>
  kind === "site" ? "Site" : kind.replace(/^./, c => c.toUpperCase());

function ArtifactCard({
  artifact,
  onOpen,
}: {
  artifact: IArtifactSummary;
  onOpen: () => void;
}) {
  return (
    <article className="shell-drive-card">
      <button type="button" className="shell-drive-card-main" onClick={onOpen}>
        <span className="shell-drive-thumb" aria-hidden="true">
          {artifact.kind === "site" ? (
            <FolderOpenIcon size={22} />
          ) : (
            <FileTextIcon size={22} />
          )}
        </span>
        <span className="shell-drive-kind">{kindLabelOf(artifact.kind)}</span>
        <strong>{artifact.title}</strong>
        <span className="shell-drive-meta">
          {artifact.threadTitle} · {artifact.creatorName}
        </span>
        <span className="shell-drive-stats">
          <span>
            <MessageSquareIcon size={11} aria-hidden="true" />
            {artifact.openCommentCount > 0
              ? `${artifact.openCommentCount} open`
              : artifact.commentCount > 0
                ? `${artifact.commentCount} ${artifact.commentCount === 1 ? "comment" : "comments"}`
                : "No comments"}
          </span>
          <span>{artifact.versionCount} versions</span>
        </span>
      </button>
      {artifact.previewUrl ? (
        <a
          className="shell-drive-open"
          href={artifact.previewUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open preview for ${artifact.title}`}
          title="Open preview"
        >
          <ExternalLinkIcon size={13} aria-hidden="true" />
        </a>
      ) : null}
    </article>
  );
}

function DriveControls({
  query,
  kind,
  onQuery,
  onKind,
}: {
  query: string;
  kind: string;
  onQuery: (value: string) => void;
  onKind: (value: string) => void;
}) {
  return (
    <div className="shell-drive-controls">
      <div className="shell-drive-search">
        <SearchIcon size={14} aria-hidden="true" />
        <Input
          aria-label="Search artifacts"
          placeholder="Search artifacts…"
          value={query}
          onValueChange={onQuery}
        />
      </div>
      <div
        className="shell-drive-filters"
        role="group"
        aria-label="Filter by kind"
      >
        {KINDS.map(option => (
          <button
            key={option.value}
            type="button"
            className="shell-drive-filter"
            data-active={kind === option.value}
            onClick={() => onKind(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DriveLoading() {
  return (
    <div className="shell-empty-state">
      <span className="shell-spinner" aria-hidden="true" />
      <p>Loading artifacts…</p>
    </div>
  );
}

function DriveEmpty({
  hasArtifacts,
  onRefresh,
}: {
  hasArtifacts: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="shell-drive-empty">
      <p>
        {hasArtifacts
          ? "No artifacts match these filters."
          : "No artifacts yet. Ask Astra in a thread to build a site and publish a preview."}
      </p>
      <button type="button" className="shell-library-back" onClick={onRefresh}>
        Refresh
      </button>
    </div>
  );
}

function DriveContent({
  artifacts,
  filtered,
  error,
  onOpen,
  onRefresh,
}: {
  artifacts: IArtifactSummary[] | null;
  filtered: IArtifactSummary[];
  error: string;
  onOpen: (artifact: IArtifactSummary) => void;
  onRefresh: () => void;
}) {
  if (error) {
    return (
      <p className="shell-form-error" role="alert">
        {error}
      </p>
    );
  }
  if (artifacts === null) return <DriveLoading />;
  if (filtered.length === 0) {
    return (
      <DriveEmpty hasArtifacts={artifacts.length > 0} onRefresh={onRefresh} />
    );
  }
  return (
    <div className="shell-drive-grid">
      {filtered.map(artifact => (
        <ArtifactCard
          key={artifact.id}
          artifact={artifact}
          onOpen={() => onOpen(artifact)}
        />
      ))}
    </div>
  );
}

export function DriveView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const [query, setQuery] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const { artifacts, error, load } = useDriveArtifacts(
    transport,
    state.home?.workspace.id,
  );
  const needle = query.trim().toLowerCase();
  const filtered = (artifacts ?? []).filter(item => {
    if (kind !== "all" && item.kind !== kind) return false;
    if (!needle) return true;
    return `${item.title} ${item.threadTitle} ${item.creatorName}`
      .toLowerCase()
      .includes(needle);
  });
  return (
    <div className="shell-drive-view">
      <header className="shell-page-header shell-drive-header">
        <div>
          <p className="shell-eyebrow">Artifacts</p>
          <h1>Drive</h1>
          <span>
            Everything agents have built across the threads you can see.
          </span>
        </div>
        <DriveControls
          query={query}
          kind={kind}
          onQuery={setQuery}
          onKind={setKind}
        />
      </header>
      <DriveContent
        artifacts={artifacts}
        filtered={filtered}
        error={error}
        onOpen={artifact => api.openArtifact(artifact.threadId, artifact.id)}
        onRefresh={load}
      />
    </div>
  );
}
