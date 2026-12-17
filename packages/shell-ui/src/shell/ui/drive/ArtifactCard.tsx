import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import {
  ExternalLinkIcon,
  FileTextIcon,
  FolderOpenIcon,
  MessageSquareIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

const kindLabelOf = (kind: IArtifactSummary["kind"]) =>
  kind === "site" ? "Site" : kind.replace(/^./, c => c.toUpperCase());

function ArtifactCardActions({
  artifact,
  canManage,
  onRename,
  onDelete,
}: {
  artifact: IArtifactSummary;
  canManage: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="shell-drive-card-actions">
      {artifact.previewUrl ? (
        <a
          className="shell-drive-action"
          href={artifact.previewUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open preview for ${artifact.title}`}
          title="Open preview"
        >
          <ExternalLinkIcon size={13} aria-hidden="true" />
        </a>
      ) : null}
      {canManage ? (
        <>
          <button
            type="button"
            className="shell-drive-action"
            aria-label={`Rename ${artifact.title}`}
            title="Rename"
            onClick={onRename}
          >
            <PencilIcon size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="shell-drive-action"
            aria-label={`Delete ${artifact.title}`}
            title="Delete"
            onClick={onDelete}
          >
            <Trash2Icon size={13} aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );
}

export function ArtifactCard({
  artifact,
  canManage,
  onOpen,
  onRename,
  onDelete,
}: {
  artifact: IArtifactSummary;
  canManage: boolean;
  onOpen: () => void;
  onRename: () => void;
  onDelete: () => void;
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
      <ArtifactCardActions
        artifact={artifact}
        canManage={canManage}
        onRename={onRename}
        onDelete={onDelete}
      />
    </article>
  );
}
