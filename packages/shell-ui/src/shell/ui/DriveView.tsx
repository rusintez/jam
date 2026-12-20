import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Input } from "@/components/ui/input";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { SearchIcon } from "lucide-react";
import { shell } from "../shell";
import { filterDriveArtifacts } from "../engine/drive";
import type { IShellTransport } from "../transport/types";
import { ArtifactCard } from "./drive/ArtifactCard";
import { DriveDialogs } from "./drive/DriveDialogs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const KINDS = [
  { value: "all", label: "All" },
  { value: "site", label: "Sites" },
  { value: "deck", label: "Decks" },
  { value: "doc", label: "Docs" },
  { value: "design", label: "Designs" },
  { value: "board", label: "Boards" },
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
          onChange={event => onQuery(event.currentTarget.value)}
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
          : "No artifacts yet. Ask Breezy in a thread to build a site, deck, doc, or other preview."}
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
  canManage,
  onOpen,
  onRename,
  onArchive,
  onRefresh,
}: {
  artifacts: IArtifactSummary[] | null;
  filtered: IArtifactSummary[];
  error: string;
  canManage: (artifact: IArtifactSummary) => boolean;
  onOpen: (artifact: IArtifactSummary) => void;
  onRename: (artifact: IArtifactSummary) => void;
  onArchive: (artifact: IArtifactSummary) => void;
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
          canManage={canManage(artifact)}
          onOpen={() => onOpen(artifact)}
          onRename={() => onRename(artifact)}
          onArchive={() => onArchive(artifact)}
        />
      ))}
    </div>
  );
}

function DriveHeader({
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
        onQuery={onQuery}
        onKind={onKind}
      />
    </header>
  );
}

const useDriveViewState = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [query, setQuery] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const [renaming, setRenaming] = React.useState<IArtifactSummary | null>(null);
  const [archiving, setArchiving] = React.useState<IArtifactSummary | null>(
    null,
  );
  const { artifacts, error, load } = useDriveArtifacts(transport, workspaceId);
  return {
    query,
    setQuery,
    kind,
    setKind,
    renaming,
    setRenaming,
    archiving,
    setArchiving,
    artifacts,
    error,
    load,
  };
};

export function DriveView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const view = useDriveViewState(transport, state.home?.workspace.id);
  const principal = state.home?.role === "principal";
  const meId = state.me?.user.id ?? "";
  const filtered = filterDriveArtifacts(view.artifacts ?? [], {
    kind: view.kind,
    query: view.query,
  });
  return (
    <div className="shell-drive-view">
      <DriveHeader
        query={view.query}
        kind={view.kind}
        onQuery={view.setQuery}
        onKind={view.setKind}
      />
      <DriveContent
        artifacts={view.artifacts}
        filtered={filtered}
        error={view.error}
        canManage={artifact => principal || artifact.createdBy === meId}
        onOpen={artifact => api.openArtifact(artifact.threadId, artifact.id)}
        onRename={view.setRenaming}
        onArchive={view.setArchiving}
        onRefresh={view.load}
      />
      <DriveDialogs
        renaming={view.renaming}
        archiving={view.archiving}
        transport={transport}
        onCloseRename={() => view.setRenaming(null)}
        onCloseArchive={() => view.setArchiving(null)}
        onChanged={() => {
          view.setRenaming(null);
          view.setArchiving(null);
          view.load();
        }}
      />
    </div>
  );
}
