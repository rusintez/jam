import * as React from "react";
import { HistoryIcon } from "../../versions/icon";
import {
  BoardsIcon,
  DownloadIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  ImageIcon,
  MoonIcon,
  PdfIcon,
  RedoIcon,
  SearchIcon,
  SunIcon,
  UndoIcon,
  UserIcon,
} from "../../icons/icons";
import { toggleFullscreenMode } from "./hooks";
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

function VersionHistoryItem({
  canHistory,
  historyOpen,
  onToggleHistory,
  onClose,
}: MenuContext) {
  if (!canHistory) return null;
  return (
    <ViewItem
      icon={<HistoryIcon />}
      label={historyOpen ? "Hide version history" : "Version history"}
      onClick={() => {
        onToggleHistory();
        onClose();
      }}
    />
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

function ViewControlsItems({
  state,
  api,
  fullscreen,
  canFullscreen,
  onClose,
}: MenuContext) {
  const dark = state.theme === "dark";
  return (
    <>
      <ViewItem
        icon={dark ? SunIcon : MoonIcon}
        label={dark ? "Use light mode" : "Use dark mode"}
        onClick={() => {
          api.toggleTheme();
          onClose();
        }}
      />
      {canFullscreen ? (
        <ViewItem
          icon={fullscreen ? ExitFullscreenIcon : FullscreenIcon}
          label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          onClick={() => {
            toggleFullscreenMode();
            onClose();
          }}
        />
      ) : null}
    </>
  );
}

export function ViewMenu(props: MenuContext) {
  const extra = props.renderMenuTools?.(props.onClose);
  return (
    <div className="board-view-menu" role="menu">
      {extra ? (
        <>
          {extra}
          <span className="board-view-menu-sep" />
        </>
      ) : null}
      <HistoryItems {...props} />
      <VersionHistoryItem {...props} />
      {props.showNavigation === false ? null : (
        <>
          <span className="board-view-menu-sep" />
          <NavigationItems {...props} />
        </>
      )}
      {props.compactView ? (
        <>
          <span className="board-view-menu-sep" />
          <ViewControlsItems {...props} />
        </>
      ) : null}
      <span className="board-view-menu-sep" />
      <ExportItems {...props} />
    </div>
  );
}
