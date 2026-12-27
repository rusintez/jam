import * as React from "react";
import type {
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  ChevronDownIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  PaletteIcon,
  PresentationIcon,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ARTIFACT_ICONS: Record<IArtifactSummary["kind"], LucideIcon> = {
  site: FolderOpenIcon,
  deck: PresentationIcon,
  doc: FileTextIcon,
  design: PaletteIcon,
  board: LayoutDashboardIcon,
  file: FileIcon,
  other: BoxIcon,
};

export type IStudioSelection =
  | { kind: "artifact"; id: string }
  | { kind: "board"; id: string }
  | null;

const selectionValue = (selection: IStudioSelection) =>
  selection ? `${selection.kind}:${selection.id}` : "";

const parseSelection = (value: string): IStudioSelection => {
  const separator = value.indexOf(":");
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  if (kind === "board") return { kind: "board", id };
  if (kind === "artifact") return { kind: "artifact", id };
  return null;
};

function MenuRow({
  icon,
  title,
  value,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
}) {
  return (
    <DropdownMenuRadioItem value={value} aria-label={title} closeOnClick>
      {icon}
      <span className="shell-studio-item-option">{title}</span>
    </DropdownMenuRadioItem>
  );
}

function BoardRows({ boards }: { boards: readonly IBoardSummary[] }) {
  if (boards.length === 0) return null;
  return (
    <>
      <DropdownMenuLabel>Boards</DropdownMenuLabel>
      {boards.map(board => (
        <MenuRow
          key={`board-${board.id}`}
          icon={<LayoutDashboardIcon size={14} aria-hidden="true" />}
          title={board.title}
          value={selectionValue({ kind: "board", id: board.id })}
        />
      ))}
    </>
  );
}

function ArtifactRows({
  artifacts,
  separator,
}: {
  artifacts: readonly IArtifactSummary[];
  separator: boolean;
}) {
  if (artifacts.length === 0) return null;
  return (
    <>
      {separator ? <DropdownMenuSeparator /> : null}
      <DropdownMenuLabel>Artifacts</DropdownMenuLabel>
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind] ?? BoxIcon;
        return (
          <MenuRow
            key={`artifact-${artifact.id}`}
            icon={<Icon size={14} aria-hidden="true" />}
            title={artifact.title}
            value={selectionValue({ kind: "artifact", id: artifact.id })}
          />
        );
      })}
    </>
  );
}

function currentItem(
  boards: readonly IBoardSummary[],
  artifacts: readonly IArtifactSummary[],
  selection: IStudioSelection,
) {
  if (selection?.kind === "board") {
    const board = boards.find(item => item.id === selection.id);
    if (board) {
      return {
        label: board.title,
        icon: <LayoutDashboardIcon size={14} aria-hidden="true" />,
      };
    }
  }
  if (selection?.kind === "artifact") {
    const artifact = artifacts.find(item => item.id === selection.id);
    if (artifact) {
      const Icon = ARTIFACT_ICONS[artifact.kind] ?? BoxIcon;
      return {
        label: artifact.title,
        icon: <Icon size={14} aria-hidden="true" />,
      };
    }
  }
  return {
    label: "Select board or artifact",
    icon: <BoxIcon size={14} aria-hidden="true" />,
  };
}

function ItemMenuContent({
  boards,
  artifacts,
  value,
  onValueChange,
}: {
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
  value: string;
  onValueChange: (value: string | null) => void;
}) {
  return (
    <DropdownMenuContent
      className="shell-studio-item-menu-content"
      align="start"
      sideOffset={6}
    >
      <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
        <BoardRows boards={boards} />
        <ArtifactRows
          artifacts={artifacts}
          separator={boards.length > 0 && artifacts.length > 0}
        />
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  );
}

export function StudioItemMenu({
  boards,
  artifacts,
  selection,
  onSelectBoard,
  onSelectArtifact,
}: {
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
  selection: IStudioSelection;
  onSelectBoard: (boardId: string) => void;
  onSelectArtifact: (artifactId: string) => void;
}) {
  if (boards.length === 0 && artifacts.length === 0) return null;
  const current = currentItem(boards, artifacts, selection);
  const onValueChange = (next: string | null) => {
    const parsed = parseSelection(next ?? "");
    if (parsed?.kind === "board") onSelectBoard(parsed.id);
    if (parsed?.kind === "artifact") onSelectArtifact(parsed.id);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="shell-studio-tool shell-studio-menu-trigger shell-studio-item-trigger"
            aria-label="Select board or artifact"
            title={current.label}
          >
            {current.icon}
            <span className="shell-studio-item-label">{current.label}</span>
            <ChevronDownIcon size={10} aria-hidden="true" />
          </button>
        }
      />
      <ItemMenuContent
        boards={boards}
        artifacts={artifacts}
        value={selectionValue(selection)}
        onValueChange={onValueChange}
      />
    </DropdownMenu>
  );
}
