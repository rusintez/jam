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

function TabCloseButton({
  title,
  selected,
  onClose,
}: {
  title: string;
  selected: boolean;
  onClose: () => void;
}) {
  return (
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
  );
}

function StudioTabEditor({
  icon,
  title,
  onCommit,
  onCancel,
}: {
  icon: React.ReactNode;
  title: string;
  onCommit: (title: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = React.useState(title);
  const commitDraft = () => {
    const next = draft.trim();
    if (!next || next === title) return onCancel();
    onCommit(next);
  };
  return (
    <span className="shell-studio-tab shell-studio-tab-editing">
      <TabsTabIcon className="shell-studio-tab-icon">{icon}</TabsTabIcon>
      <input
        className="shell-studio-tab-input"
        aria-label={`Rename ${title}`}
        autoFocus
        value={draft}
        onChange={event => setDraft(event.currentTarget.value)}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => event.stopPropagation()}
        onDoubleClick={event => event.stopPropagation()}
        onBlur={commitDraft}
        onKeyDown={event => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          }
        }}
      />
    </span>
  );
}

const useStudioTabRename = (onRename?: (title: string) => Promise<void>) => {
  const [editing, setEditing] = React.useState(false);
  const start = () => {
    if (onRename) setEditing(true);
  };
  const cancel = () => setEditing(false);
  const commit = async (next: string) => {
    setEditing(false);
    if (!onRename) return;
    try {
      await onRename(next);
    } catch {
      // The existing tab title remains when the rename request fails.
    }
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "F2" || editing) return;
    event.preventDefault();
    start();
  };
  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (
      event.target instanceof Element &&
      event.target.closest(".shell-studio-tab-close")
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    start();
  };
  return { editing, start, cancel, commit, onKeyDown, onDoubleClick };
};

function StudioTab({
  icon,
  title,
  value,
  selected,
  onClose,
  onRename,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  selected: boolean;
  onClose: () => void;
  onRename?: (title: string) => Promise<void>;
}) {
  const rename = useStudioTabRename(onRename);
  return (
    <div
      className="shell-studio-tab-wrap"
      data-selected={selected ? "" : undefined}
      title={onRename ? "Double-click or press F2 to rename" : undefined}
      onKeyDownCapture={rename.onKeyDown}
      onDoubleClickCapture={onRename ? rename.onDoubleClick : undefined}
    >
      {rename.editing && onRename ? (
        <StudioTabEditor
          icon={icon}
          title={title}
          onCommit={next => void rename.commit(next)}
          onCancel={rename.cancel}
        />
      ) : (
        <TabsTab value={value} className="shell-studio-tab" title={title}>
          <TabsTabIcon className="shell-studio-tab-icon">{icon}</TabsTabIcon>
          <span className="shell-studio-tab-label">{title}</span>
        </TabsTab>
      )}
      <TabCloseButton title={title} selected={selected} onClose={onClose} />
    </div>
  );
}

function StudioTabItems({
  boards,
  artifacts,
  selectedValue,
  onCloseTab,
  onRenameBoard,
}: {
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
  selectedValue: string | null;
  onCloseTab: (selection: IStudioTabSelection) => void;
  onRenameBoard?: (boardId: string, title: string) => Promise<void>;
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
            onRename={
              onRenameBoard
                ? title => onRenameBoard(board.id, title)
                : undefined
            }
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
  onRenameBoard,
}: {
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  selection: IStudioTabSelection;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onCloseTab: (selection: IStudioTabSelection) => void;
  onRenameBoard?: (boardId: string, title: string) => Promise<void>;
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
          onRenameBoard={onRenameBoard}
        />
      </TabsList>
    </Tabs>
  );
}
