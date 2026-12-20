import * as React from "react";
import type {
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  PaletteIcon,
  PresentationIcon,
  type LucideIcon,
} from "lucide-react";

const ARTIFACT_ICONS: Record<IArtifactSummary["kind"], LucideIcon> = {
  site: FolderOpenIcon,
  deck: PresentationIcon,
  doc: FileTextIcon,
  design: PaletteIcon,
  board: LayoutDashboardIcon,
  file: FileIcon,
  other: BoxIcon,
};

export type IStudioTabSelection =
  | { kind: "artifact"; id: string }
  | { kind: "board"; id: string }
  | null;

function TabButton({
  icon,
  title,
  active,
  onSelect,
}: {
  icon: React.ReactNode;
  title: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      className="shell-studio-tab"
      data-active={active}
      aria-selected={active}
      title={title}
      onClick={onSelect}
    >
      {icon}
      <span>{title}</span>
    </button>
  );
}

export function StudioTabs({
  artifacts,
  boards,
  selection,
  onSelectArtifact,
  onSelectBoard,
}: {
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  selection: IStudioTabSelection;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
}) {
  if (artifacts.length === 0 && boards.length === 0) return null;
  return (
    <div className="shell-studio-tabs" role="tablist" aria-label="Studio tabs">
      {boards.map(board => (
        <TabButton
          key={`board-${board.id}`}
          icon={<LayoutDashboardIcon size={13} aria-hidden="true" />}
          title={board.title}
          active={selection?.kind === "board" && selection.id === board.id}
          onSelect={() => onSelectBoard(board.id)}
        />
      ))}
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind] ?? BoxIcon;
        return (
          <TabButton
            key={`artifact-${artifact.id}`}
            icon={<Icon size={13} aria-hidden="true" />}
            title={artifact.title}
            active={
              selection?.kind === "artifact" && selection.id === artifact.id
            }
            onSelect={() => onSelectArtifact(artifact.id)}
          />
        );
      })}
    </div>
  );
}
