import * as React from "react";
import type {
  IArtifactSummary,
  IBoardSummary,
  IProjectStyleGuide,
  IResourceKind,
  ISite,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  MonitorIcon,
  PaletteIcon,
  PlugIcon,
  PresentationIcon,
  SparklesIcon,
  TerminalIcon,
  type LucideIcon,
} from "lucide-react";
import { contextResourceKindLabel } from "../../engine/context";

const ARTIFACT_META: Record<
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

const RESOURCE_ICONS: Record<IResourceKind, LucideIcon> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  computer: MonitorIcon,
  sandbox: TerminalIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: KeyRoundIcon,
  secret: KeyRoundIcon,
  skill: SparklesIcon,
  other: BoxIcon,
};

function ArtifactRow({
  artifact,
  onOpen,
}: {
  artifact: IArtifactSummary;
  onOpen: () => void;
}) {
  const meta = ARTIFACT_META[artifact.kind] ?? ARTIFACT_META.other;
  const Icon = meta.icon;
  return (
    <button
      type="button"
      className="shell-context-row shell-context-asset shell-context-asset-button"
      onClick={onOpen}
    >
      <span className="shell-context-row-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="shell-context-row-copy">
        <strong>{artifact.title}</strong>
        <span>
          {meta.label} · {artifact.versionCount}{" "}
          {artifact.versionCount === 1 ? "version" : "versions"}
        </span>
      </span>
      <ChevronRightIcon
        className="shell-context-row-trailing"
        size={14}
        aria-hidden="true"
      />
    </button>
  );
}

function BoardRow({
  board,
  onOpen,
}: {
  board: IBoardSummary;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="shell-context-row shell-context-asset shell-context-asset-button"
      onClick={onOpen}
    >
      <span className="shell-context-row-icon" aria-hidden="true">
        <LayoutDashboardIcon size={15} />
      </span>
      <span className="shell-context-row-copy">
        <strong>{board.title}</strong>
        <span>
          Jam board · {board.commentCount}{" "}
          {board.commentCount === 1 ? "comment" : "comments"}
        </span>
      </span>
      <ChevronRightIcon
        className="shell-context-row-trailing"
        size={14}
        aria-hidden="true"
      />
    </button>
  );
}

function StyleGuideRow({
  guide,
  onOpen,
}: {
  guide: IProjectStyleGuide;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="shell-context-row shell-context-asset shell-context-asset-button"
      onClick={onOpen}
    >
      <span className="shell-context-row-icon" aria-hidden="true">
        <FileTextIcon size={15} />
      </span>
      <span className="shell-context-row-copy">
        <strong>{guide.name}</strong>
        <span>Project style guide</span>
      </span>
      <ChevronRightIcon
        className="shell-context-row-trailing"
        size={14}
        aria-hidden="true"
      />
    </button>
  );
}

function SiteRow({ site }: { site: ISite }) {
  const host = site.url.replace(/^https?:\/\//, "");
  return (
    <a
      className="shell-context-row shell-context-asset"
      href={site.url}
      target="_blank"
      rel="noreferrer"
    >
      <span className="shell-context-row-icon" aria-hidden="true">
        <GlobeIcon size={15} />
      </span>
      <span className="shell-context-row-copy">
        <strong>{site.title}</strong>
        <span>Live site · {host}</span>
      </span>
      <ExternalLinkIcon
        className="shell-context-row-trailing"
        size={13}
        aria-hidden="true"
      />
    </a>
  );
}

function LinkedResourceRow({ link }: { link: IThreadResourceLink }) {
  const Icon = RESOURCE_ICONS[link.kind as IResourceKind] ?? BoxIcon;
  return (
    <div className="shell-context-row shell-context-asset">
      <span className="shell-context-row-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="shell-context-row-copy">
        <strong>{link.name}</strong>
        <span>{contextResourceKindLabel(link.kind)}</span>
      </div>
    </div>
  );
}

export function AssetRows({
  styleGuide,
  artifacts,
  boards,
  sites,
  resources,
  onOpenArtifact,
  onOpenBoard,
  onOpenStyleGuide,
}: {
  styleGuide: IProjectStyleGuide | null;
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  sites: readonly ISite[];
  resources: readonly IThreadResourceLink[];
  onOpenArtifact: (artifactId: string) => void;
  onOpenBoard: (boardId: string) => void;
  onOpenStyleGuide: () => void;
}) {
  return (
    <div className="shell-context-list">
      {styleGuide ? (
        <StyleGuideRow guide={styleGuide} onOpen={onOpenStyleGuide} />
      ) : null}
      {boards.map(board => (
        <BoardRow
          key={`board-${board.id}`}
          board={board}
          onOpen={() => onOpenBoard(board.id)}
        />
      ))}
      {artifacts.map(artifact => (
        <ArtifactRow
          key={`artifact-${artifact.id}`}
          artifact={artifact}
          onOpen={() => onOpenArtifact(artifact.id)}
        />
      ))}
      {sites.map(site => (
        <SiteRow key={`site-${site.id}`} site={site} />
      ))}
      {resources.map(resource => (
        <LinkedResourceRow
          key={`resource-${resource.resourceId}`}
          link={resource}
        />
      ))}
    </div>
  );
}
