import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import {
  ArchiveIcon,
  BoxIcon,
  ExternalLinkIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  PaletteIcon,
  PencilIcon,
  PresentationIcon,
  type LucideIcon,
} from "lucide-react";

const KIND_META: Record<
  IArtifactSummary["kind"],
  { label: string; icon: LucideIcon }
> = {
  site: { label: "Site", icon: FolderOpenIcon },
  deck: { label: "Deck", icon: PresentationIcon },
  doc: { label: "Doc", icon: FileTextIcon },
  design: { label: "Design", icon: PaletteIcon },
  board: { label: "Board", icon: LayoutDashboardIcon },
  file: { label: "File", icon: FileIcon },
  other: { label: "Other", icon: BoxIcon },
};

function ArtifactCardActions({
  artifact,
  canManage,
  onRename,
  onArchive,
}: {
  artifact: IArtifactSummary;
  canManage: boolean;
  onRename: () => void;
  onArchive: () => void;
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
            aria-label={`Archive ${artifact.title}`}
            title="Archive"
            onClick={onArchive}
          >
            <ArchiveIcon size={13} aria-hidden="true" />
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
  onArchive,
}: {
  artifact: IArtifactSummary;
  canManage: boolean;
  onOpen: () => void;
  onRename: () => void;
  onArchive: () => void;
}) {
  const kindMeta = KIND_META[artifact.kind] ?? {
    label: artifact.kind,
    icon: FileTextIcon,
  };
  return (
    <article className="shell-drive-card">
      <button type="button" className="shell-drive-card-main" onClick={onOpen}>
        <span className="shell-drive-thumb" aria-hidden="true">
          {React.createElement(kindMeta.icon, { size: 22 })}
        </span>
        <span className="shell-drive-kind">{kindMeta.label}</span>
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
        onArchive={onArchive}
      />
    </article>
  );
}
