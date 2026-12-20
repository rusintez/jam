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
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
}) {
  return (
    <TabsTab value={value} className="shell-studio-tab" title={title}>
      <TabsTabIcon className="shell-studio-tab-icon">{icon}</TabsTabIcon>
      <span className="shell-studio-tab-label">{title}</span>
    </TabsTab>
  );
}

function StudioTabItems({
  boards,
  artifacts,
}: {
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
}) {
  return (
    <>
      {boards.map(board => (
        <StudioTab
          key={`board-${board.id}`}
          value={tabValue("board", board.id)}
          icon={<LayoutDashboardIcon size={14} aria-hidden="true" />}
          title={board.title}
        />
      ))}
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind] ?? BoxIcon;
        return (
          <StudioTab
            key={`artifact-${artifact.id}`}
            value={tabValue("artifact", artifact.id)}
            icon={<Icon size={14} aria-hidden="true" />}
            title={artifact.title}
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
}: {
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  selection: IStudioTabSelection;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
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
        <StudioTabItems boards={boards} artifacts={artifacts} />
      </TabsList>
    </Tabs>
  );
}
