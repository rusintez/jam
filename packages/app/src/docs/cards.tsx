import * as React from "react";
import { MoreIcon } from "./icons";
import { updatedLabel } from "./notifications";
import { useDismiss } from "./use-dismiss";
import type { DocSummary } from "./types";

function RenameForm({
  draft,
  setDraft,
  onSave,
  onCancel,
}: {
  draft: string;
  setDraft: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const done = React.useRef(false);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save) onSave();
    else onCancel();
  };

  return (
    <form
      className="docs-rename"
      onSubmit={event => {
        event.preventDefault();
        finish(true);
      }}
    >
      <input
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          }
        }}
        aria-label="Board title"
        autoFocus
      />
    </form>
  );
}

function DocPreview({ doc }: { doc: DocSummary }) {
  return (
    <a className="docs-card-preview" href={`/board/${doc.id}`}>
      {doc.thumbnailRev ? (
        <img
          src={`/api/docs/${doc.id}/thumbnail?v=${doc.thumbnailRev}`}
          alt=""
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true">{doc.title.slice(0, 1).toUpperCase()}</span>
      )}
    </a>
  );
}

function CardMenuPopover({
  doc,
  onRename,
  onDuplicate,
  onDelete,
  onClose,
}: {
  doc: DocSummary;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const actions = [
    { label: "Rename", run: onRename },
    ...(doc.role === "viewer"
      ? []
      : [{ label: "Duplicate", run: onDuplicate }]),
    ...(doc.role === "owner"
      ? [{ label: "Delete", run: onDelete, danger: true }]
      : []),
  ];
  return (
    <div className="docs-card-menu-popover" role="menu">
      <a href={`/board/${doc.id}`} role="menuitem">
        Open
      </a>
      {actions.map(action => (
        <button
          key={action.label}
          type="button"
          role="menuitem"
          className={action.danger ? "docs-menu-danger" : undefined}
          onClick={() => {
            onClose();
            action.run();
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

function CardMenu({
  doc,
  onRename,
  onDuplicate,
  onDelete,
}: {
  doc: DocSummary;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  useDismiss(ref, open, () => setOpen(false));

  return (
    <div className="docs-card-menu" ref={ref}>
      <button
        type="button"
        className="docs-card-more"
        onClick={() => setOpen(value => !value)}
        aria-label="Board actions"
        aria-expanded={open}
      >
        {MoreIcon}
      </button>
      {open ? (
        <CardMenuPopover
          doc={doc}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function DocCardBody({
  doc,
  editing,
  draft,
  setDraft,
  onSaveRename,
  onCancelRename,
}: {
  doc: DocSummary;
  editing: boolean;
  draft: string;
  setDraft: (value: string) => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
}) {
  return (
    <div className="docs-card-body">
      {editing ? (
        <RenameForm
          draft={draft}
          setDraft={setDraft}
          onSave={onSaveRename}
          onCancel={onCancelRename}
        />
      ) : (
        <a className="docs-card-title" href={`/board/${doc.id}`}>
          {doc.title}
        </a>
      )}
      <p className="docs-card-meta">
        {doc.role} · {updatedLabel(doc.updatedAt)}
      </p>
    </div>
  );
}

export function DocCard({
  doc,
  editing,
  draft,
  setDraft,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  doc: DocSummary;
  editing: boolean;
  draft: string;
  setDraft: (value: string) => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="docs-card">
      <DocPreview doc={doc} />
      {!editing ? (
        <CardMenu
          doc={doc}
          onRename={onStartRename}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      ) : null}
      <DocCardBody
        doc={doc}
        editing={editing}
        draft={draft}
        setDraft={setDraft}
        onSaveRename={onSaveRename}
        onCancelRename={onCancelRename}
      />
    </article>
  );
}

function RecentCard({ doc }: { doc: DocSummary }) {
  return (
    <article className="docs-card">
      <DocPreview doc={doc} />
      <div className="docs-card-body">
        <a className="docs-card-title" href={`/board/${doc.id}`}>
          {doc.title}
        </a>
        <p className="docs-card-meta">
          {doc.role} · {updatedLabel(doc.updatedAt)}
        </p>
      </div>
    </article>
  );
}

export function RecentSection({
  docs,
  own,
}: {
  docs: DocSummary[];
  own: DocSummary[];
}) {
  const recent = docs.filter(item => !own.some(doc => doc.id === item.id));
  if (!recent.length) return null;
  return (
    <section className="docs-section">
      <h2 className="docs-section-title">Recently opened</h2>
      <div className="docs-grid">
        {recent.map(doc => (
          <RecentCard key={doc.id} doc={doc} />
        ))}
      </div>
    </section>
  );
}
