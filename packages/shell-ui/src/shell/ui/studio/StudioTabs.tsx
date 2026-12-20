import * as React from "react";
import { Tabs, TabsList, TabsTab, TabsTabIcon } from "@ui-sdk/react/tabs";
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
  XIcon,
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

const tabValue = (kind: "artifact" | "board", id: string) => `${kind}:${id}`;

function StudioTab({
  icon,
  title,
  value,
  selected,
  onClose,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  selected: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="shell-studio-tab-wrap"
      data-selected={selected ? "" : undefined}
    >
      <TabsTab value={value} className="shell-studio-tab" title={title}>
        <TabsTabIcon className="shell-studio-tab-icon">{icon}</TabsTabIcon>
        <span className="shell-studio-tab-label">{title}</span>
      </TabsTab>
      <button
        type="button"
        className="shell-studio-tab-close"
        aria-label={`Close ${title}`}
        title={`Close ${title}`}
        tabIndex={selected ? 0 : -1}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }}
      >
        <XIcon size={12} aria-hidden="true" />
      </button>
    </div>
  );
}

function StudioTabItems({
  boards,
  artifacts,
  selectedValue,
  onCloseTab,
}: {
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
  selectedValue: string | null;
  onCloseTab: (selection: IStudioTabSelection) => void;
}) {
  return (
    <>
      {boards.map(board => {
        const value = tabValue("board", board.id);
        return (
          <StudioTab
            key={`board-${board.id}`}
            value={value}
            selected={selectedValue === value}
            icon={<LayoutDashboardIcon size={14} aria-hidden="true" />}
            title={board.title}
            onClose={() => onCloseTab({ kind: "board", id: board.id })}
          />
        );
      })}
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind] ?? BoxIcon;
        const value = tabValue("artifact", artifact.id);
        return (
          <StudioTab
            key={`artifact-${artifact.id}`}
            value={value}
            selected={selectedValue === value}
            icon={<Icon size={14} aria-hidden="true" />}
            title={artifact.title}
            onClose={() => onCloseTab({ kind: "artifact", id: artifact.id })}
          />
        );
      })}
    </>
  );
}

const selectionFromValue = (value: string | null): IStudioTabSelection => {
  if (!value) return null;
  const separator = value.indexOf(":");
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  if (kind === "board") return { kind: "board", id };
  if (kind === "artifact") return { kind: "artifact", id };
  return null;
};

export function StudioTabs({
  artifacts,
  boards,
  selection,
  onSelectArtifact,
  onSelectBoard,
  onCloseTab,
}: {
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  selection: IStudioTabSelection;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onCloseTab: (selection: IStudioTabSelection) => void;
}) {
  if (artifacts.length === 0 && boards.length === 0) return null;
  const selectedValue = selection
    ? tabValue(selection.kind, selection.id)
    : null;
  const onValueChange = (value: string | null) => {
    const next = selectionFromValue(value);
    if (next?.kind === "board") onSelectBoard(next.id);
    if (next?.kind === "artifact") onSelectArtifact(next.id);
  };
  return (
    <Tabs
      value={selectedValue}
      onValueChange={onValueChange}
      className="shell-studio-tabs-root"
    >
      <TabsList className="shell-studio-tabs" aria-label="Studio tabs">
        <StudioTabItems
          boards={boards}
          artifacts={artifacts}
          selectedValue={selectedValue}
          onCloseTab={onCloseTab}
        />
      </TabsList>
    </Tabs>
  );
}
