import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IAuditEvent, IWorkspaceTeam } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { AUDIT_CATEGORIES } from "../../engine/audit";
import { AuditEventRow } from "./AuditEventRow";
import { useAuditEvents } from "./useAuditEvents";

type ISelectOption = { value: string; label: string };

function AuditFilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly ISelectOption[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="shell-audit-filter">
      <span>{label}</span>
      <select
        className="shell-audit-select"
        aria-label={`Filter by ${label.toLowerCase()}`}
        value={value}
        onChange={event => onChange(event.target.value)}
      >
        {options.map(option => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function AuditFilters({
  kind,
  actor,
  team,
  onKind,
  onActor,
  onClear,
}: {
  kind: string;
  actor: string;
  team: IWorkspaceTeam | null;
  onKind: (value: string) => void;
  onActor: (value: string) => void;
  onClear: () => void;
}) {
  const actorOptions = React.useMemo<ISelectOption[]>(
    () => [
      { value: "", label: "Anyone" },
      ...(team?.members ?? []).map(member => ({
        value: member.userId,
        label: member.name || member.email,
      })),
    ],
    [team],
  );
  return (
    <div className="shell-audit-filters">
      <AuditFilterSelect
        label="Category"
        value={kind}
        options={AUDIT_CATEGORIES}
        onChange={onKind}
      />
      <AuditFilterSelect
        label="Actor"
        value={actor}
        options={actorOptions}
        onChange={onActor}
      />
      {kind || actor ? <Button onClick={onClear}>Clear filters</Button> : null}
    </div>
  );
}

function AuditStateMessage({
  loading,
  error,
  empty,
  filtered,
}: {
  loading: boolean;
  error: string;
  empty: boolean;
  filtered: boolean;
}) {
  if (error) {
    return (
      <p className="shell-form-error" role="alert">
        {error}
      </p>
    );
  }
  if (loading) {
    return (
      <div className="shell-workspace-loading">
        <span className="shell-spinner" aria-hidden="true" />
        Loading activity…
      </div>
    );
  }
  if (!empty) return null;
  return (
    <p className="shell-library-empty">
      {filtered
        ? "No activity matches these filters."
        : "No activity recorded for this workspace yet."}
    </p>
  );
}

function AuditList({
  events,
  onOpenThread,
}: {
  events: IAuditEvent[];
  onOpenThread: (threadId: string) => void;
}) {
  return (
    <div className="shell-audit-list">
      {events.map(event => (
        <AuditEventRow
          key={event.id}
          event={event}
          onOpenThread={onOpenThread}
        />
      ))}
    </div>
  );
}

function AuditLoadMore({
  nextCursor,
  loadingMore,
  onLoadMore,
}: {
  nextCursor: string | null;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  if (!nextCursor) return null;
  return (
    <div className="shell-audit-more">
      <Button disabled={loadingMore} onClick={onLoadMore}>
        {loadingMore ? "Loading…" : "Load more"}
      </Button>
    </div>
  );
}

export function ActivityCategoryView({
  transport,
  workspaceId,
  team,
  onOpenThread,
}: {
  transport: IShellTransport;
  workspaceId: string;
  team: IWorkspaceTeam | null;
  onOpenThread: (threadId: string) => void;
}) {
  const audit = useAuditEvents(transport, workspaceId);
  const events = audit.events ?? [];
  const filtered = Boolean(audit.kind || audit.actor);
  return (
    <div className="shell-audit-view">
      <AuditFilters
        kind={audit.kind}
        actor={audit.actor}
        team={team}
        onKind={audit.setKind}
        onActor={audit.setActor}
        onClear={audit.clear}
      />
      <AuditStateMessage
        loading={audit.loading}
        error={audit.error}
        empty={!audit.loading && events.length === 0}
        filtered={filtered}
      />
      {events.length > 0 ? (
        <AuditList events={events} onOpenThread={onOpenThread} />
      ) : null}
      <AuditLoadMore
        nextCursor={audit.nextCursor}
        loadingMore={audit.loadingMore}
        onLoadMore={audit.loadMore}
      />
    </div>
  );
}
