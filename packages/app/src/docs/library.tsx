import * as React from "react";
import { DocCard, RecentSection } from "./cards";
import type { DocSummary } from "./types";

function EmptyState() {
  return (
    <div className="docs-empty-state">
      <h2>No boards yet</h2>
      <p>Create one with +.</p>
    </div>
  );
}

function DocsGrid({
  docs,
  editingId,
  draft,
  setDraft,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  docs: DocSummary[];
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  onStartRename: (doc: DocSummary) => void;
  onCancelRename: () => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
}) {
  return (
    <div className="docs-grid">
      {docs.map(doc => (
        <DocCard
          key={doc.id}
          doc={doc}
          editing={editingId === doc.id}
          draft={draft}
          setDraft={setDraft}
          onStartRename={() => onStartRename(doc)}
          onCancelRename={onCancelRename}
          onSaveRename={() => onSaveRename(doc)}
          onDuplicate={() => onDuplicate(doc)}
          onDelete={() => onDelete(doc)}
        />
      ))}
    </div>
  );
}

const filterDocs = (docs: DocSummary[], query: string) => {
  const needle = query.trim().toLowerCase();
  return needle
    ? docs.filter(doc => doc.title.toLowerCase().includes(needle))
    : docs;
};

function DocsSearch({
  query,
  setQuery,
}: {
  query: string;
  setQuery: (value: string) => void;
}) {
  return (
    <label className="docs-search">
      <span className="docs-search-label">Search boards</span>
      <input
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Search boards"
        aria-label="Search boards"
      />
    </label>
  );
}

function DocsLibraryStatus({
  loading,
  error,
  hasAny,
  hasMatches,
  query,
}: {
  loading: boolean;
  error: string;
  hasAny: boolean;
  hasMatches: boolean;
  query: string;
}) {
  if (error) return <p className="docs-error">{error}</p>;
  if (loading) return <p className="docs-empty">Loading boards…</p>;
  if (!hasAny) return <EmptyState />;
  if (!hasMatches) {
    return <p className="docs-empty">No boards match “{query.trim()}”.</p>;
  }
  return null;
}

function DocsLibraryResults({
  filtered,
  filteredRecent,
  editingId,
  draft,
  setDraft,
  setEditingId,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  filtered: DocSummary[];
  filteredRecent: DocSummary[];
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  setEditingId: (value: string | null) => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
}) {
  return (
    <>
      <DocsGrid
        docs={filtered}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        onStartRename={doc => {
          setEditingId(doc.id);
          setDraft(doc.title);
        }}
        onCancelRename={() => setEditingId(null)}
        onSaveRename={onSaveRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />
      <RecentSection docs={filteredRecent} own={filtered} />
    </>
  );
}

type IDocsLibraryProps = {
  docs: DocSummary[];
  recent: DocSummary[];
  loading: boolean;
  error: string;
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  setEditingId: (value: string | null) => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
};

export function DocsLibrary({
  docs,
  recent,
  loading,
  error,
  editingId,
  draft,
  setDraft,
  setEditingId,
  onSaveRename,
  onDuplicate,
  onDelete,
}: IDocsLibraryProps) {
  const [query, setQuery] = React.useState("");
  const filtered = filterDocs(docs, query);
  const filteredRecent = filterDocs(recent, query);
  return (
    <>
      <DocsSearch query={query} setQuery={setQuery} />
      <DocsLibraryStatus
        loading={loading}
        error={error}
        hasAny={Boolean(docs.length || recent.length)}
        hasMatches={Boolean(filtered.length || filteredRecent.length)}
        query={query}
      />
      <DocsLibraryResults
        filtered={filtered}
        filteredRecent={filteredRecent}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        setEditingId={setEditingId}
        onSaveRename={onSaveRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />
    </>
  );
}
