import * as React from "react";
import { SearchIcon } from "lucide-react";
import { accountLibraryPath } from "../../engine/routes";
import {
  mentionKindLabel,
  type IMentionGroup,
  type IMentionTarget,
} from "../../engine/mentions";
import { mentionInitials, MentionKindIcon } from "./MentionChip";

const highlightLabel = (label: string, query: string): React.ReactNode => {
  const q = query.trim().toLowerCase();
  if (!q) return label;
  const lower = label.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let index = lower.indexOf(q);
  if (index === -1) return label;
  while (index !== -1) {
    if (index > cursor) parts.push(label.slice(cursor, index));
    parts.push(
      <mark key={`${index}-${parts.length}`}>
        {label.slice(index, index + q.length)}
      </mark>,
    );
    cursor = index + q.length;
    index = lower.indexOf(q, cursor);
  }
  if (cursor < label.length) parts.push(label.slice(cursor));
  return parts;
};

type IIndexedRow = { target: IMentionTarget; index: number };

const indexGroups = (groups: readonly IMentionGroup[]) => {
  const rows: IIndexedRow[] = [];
  const byGroup = groups.map(group => ({
    label: group.label,
    rows: group.items.map(target => {
      const row = { target, index: rows.length };
      rows.push(row);
      return row;
    }),
  }));
  return { byGroup, rows };
};

function OptionIcon({ target }: { target: IMentionTarget }) {
  if (target.kind === "user") {
    return (
      <span
        className="shell-mention-option-icon shell-mention-option-avatar"
        aria-hidden="true"
      >
        {mentionInitials(target.label)}
      </span>
    );
  }
  return (
    <span className="shell-mention-option-icon" aria-hidden="true">
      <MentionKindIcon kind={target.kind} />
    </span>
  );
}

function PickerRow({
  row,
  active,
  query,
  idPrefix,
  onPick,
  onHover,
}: {
  row: IIndexedRow;
  active: boolean;
  query: string;
  idPrefix: string;
  onPick: (index: number) => void;
  onHover: (index: number) => void;
}) {
  const { target, index } = row;
  return (
    <div
      id={`${idPrefix}-option-${index}`}
      role="option"
      aria-selected={active}
      className={`shell-mention-option${active ? " is-active" : ""}`}
      onMouseDown={event => {
        event.preventDefault();
        onPick(index);
      }}
      onMouseEnter={() => onHover(index)}
    >
      <OptionIcon target={target} />
      <span className="shell-mention-option-label">
        {highlightLabel(target.label, query)}
      </span>
      <span className="shell-mention-option-kind">
        {mentionKindLabel(target.kind)}
      </span>
      {active ? (
        <span className="shell-mention-option-enter" aria-hidden="true">
          ↵
        </span>
      ) : null}
    </div>
  );
}

function PickerFooter({ count }: { count: string }) {
  return (
    <div className="shell-mention-foot">
      <span>
        <kbd>↑</kbd>
        <kbd>↓</kbd> move
      </span>
      <span>
        <kbd>↵</kbd> pick
      </span>
      <span>
        <kbd>esc</kbd> close
      </span>
      <span className="shell-mention-count">{count}</span>
    </div>
  );
}

function EmptyState({
  query,
  accountId,
}: {
  query: string;
  accountId: string | null;
}) {
  return (
    <div className="shell-mention-empty">
      <span className="shell-mention-empty-icon" aria-hidden="true">
        <SearchIcon size={15} />
      </span>
      <strong>No matches for “{query}”</strong>
      <span>Try a person, site, board, file or skill name.</span>
      {accountId ? (
        <a
          className="shell-mention-empty-link"
          href={accountLibraryPath(accountId)}
        >
          Open Library
        </a>
      ) : null}
    </div>
  );
}

function EmptyPicker({
  query,
  accountId,
}: {
  query: string;
  accountId: string | null;
}) {
  return (
    <>
      <EmptyState query={query} accountId={accountId} />
      <div className="shell-mention-foot">
        <span>
          <kbd>esc</kbd> close
        </span>
        <span className="shell-mention-count">0 matches</span>
      </div>
    </>
  );
}

function PickerList({
  byGroup,
  activeIndex,
  query,
  listId,
  onPick,
  onHover,
}: {
  byGroup: ReturnType<typeof indexGroups>["byGroup"];
  activeIndex: number;
  query: string;
  listId: string;
  onPick: (index: number) => void;
  onHover: (index: number) => void;
}) {
  return (
    <div className="shell-mention-list">
      {byGroup.map(group => (
        <React.Fragment key={group.label}>
          <div className="shell-mention-group">{group.label}</div>
          {group.rows.map(row => (
            <PickerRow
              key={`${row.target.kind}:${row.target.id}`}
              row={row}
              active={row.index === activeIndex}
              query={query}
              idPrefix={listId}
              onPick={onPick}
              onHover={onHover}
            />
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

const countLabel = (total: number, query: string) =>
  query ? `${total} match${total === 1 ? "" : "es"}` : `${total} results`;

export type IMentionPickerProps = {
  groups: readonly IMentionGroup[];
  query: string;
  activeIndex: number;
  accountId: string | null;
  listId: string;
  onPick: (index: number) => void;
  onHover: (index: number) => void;
};

export function MentionPicker({
  groups,
  query,
  activeIndex,
  accountId,
  listId,
  onPick,
  onHover,
}: IMentionPickerProps) {
  const { byGroup, rows } = React.useMemo(() => indexGroups(groups), [groups]);
  const trimmed = query.trim();
  return (
    <div
      id={listId}
      className="shell-mention-picker"
      role="listbox"
      aria-label="Mentions"
    >
      {rows.length === 0 ? (
        <EmptyPicker query={trimmed} accountId={accountId} />
      ) : (
        <>
          <PickerList
            byGroup={byGroup}
            activeIndex={activeIndex}
            query={query}
            listId={listId}
            onPick={onPick}
            onHover={onHover}
          />
          <PickerFooter count={countLabel(rows.length, trimmed)} />
        </>
      )}
    </div>
  );
}
