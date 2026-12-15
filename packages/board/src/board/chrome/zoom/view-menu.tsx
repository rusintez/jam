import * as React from "react";
import {
  BoardsIcon,
  DownloadIcon,
  ImageIcon,
  PdfIcon,
  RedoIcon,
  SearchIcon,
  UndoIcon,
  UserIcon,
} from "../../icons/icons";
import type { MenuContext } from "./types";

function ViewItem({
  icon,
  label,
  hint,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onClick}>
      {icon}
      <span>{label}</span>
      {hint ? <kbd>{hint}</kbd> : null}
    </button>
  );
}

function HistoryItems({ state, api, onClose }: MenuContext) {
  return (
    <>
      <ViewItem
        icon={UndoIcon}
        label="Undo"
        hint="⌘Z"
        disabled={!state.history.past}
        onClick={() => {
          api.undo();
          onClose();
        }}
      />
      <ViewItem
        icon={RedoIcon}
        label="Redo"
        hint="⇧⌘Z"
        disabled={!state.history.future}
        onClick={() => {
          api.redo();
          onClose();
        }}
      />
    </>
  );
}

function NavigationItems({ onCommand, onClose }: MenuContext) {
  return (
    <>
      <ViewItem
        icon={SearchIcon}
        label="Commands"
        hint="⌘K"
        onClick={() => {
          onCommand();
          onClose();
        }}
      />
      <ViewItem
        icon={BoardsIcon}
        label="All boards"
        onClick={() => {
          window.location.href = "/";
          onClose();
        }}
      />
      <ViewItem
        icon={UserIcon}
        label="Account"
        onClick={() => {
          window.location.href = "/login";
          onClose();
        }}
      />
    </>
  );
}

function ExportItems({
  api,
  onExportPng,
  onExportPdf,
  exporting,
  onClose,
}: MenuContext) {
  return (
    <>
      <ViewItem
        icon={ImageIcon}
        label={exporting ? "Exporting…" : "Export PNG"}
        disabled={exporting}
        onClick={() => {
          onExportPng();
          onClose();
        }}
      />
      <ViewItem
        icon={PdfIcon}
        label={exporting ? "Exporting…" : "Export PDF"}
        disabled={exporting}
        onClick={() => {
          onExportPdf();
          onClose();
        }}
      />
      <ViewItem
        icon={DownloadIcon}
        label="Export JSON"
        onClick={() => {
          api.exportJson();
          onClose();
        }}
      />
    </>
  );
}

export function ViewMenu(props: MenuContext) {
  return (
    <div className="board-view-menu" role="menu">
      <HistoryItems {...props} />
      <span className="board-view-menu-sep" />
      <NavigationItems {...props} />
      <span className="board-view-menu-sep" />
      <ExportItems {...props} />
    </div>
  );
}
