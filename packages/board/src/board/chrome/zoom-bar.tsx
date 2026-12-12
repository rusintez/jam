import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { BoardZoom } from "../parts";
import {
  BoardsIcon,
  DownloadIcon,
  ExitFullscreenIcon,
  FitIcon,
  FullscreenIcon,
  ImageIcon,
  MinusIcon,
  MoonIcon,
  MoreIcon,
  PdfIcon,
  PlusIcon,
  RedoIcon,
  SearchIcon,
  SunIcon,
  UndoIcon,
  UserIcon,
} from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

type ViewProps = {
  state: BoardState;
  api: BoardApi;
  onCommand: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  exporting: boolean;
};

const toggleFullscreenMode = () => {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return;
  }
  void document.documentElement.requestFullscreen().catch(() => undefined);
};

const useFullscreen = () => {
  const [fullscreen, setFullscreen] = React.useState(
    () => typeof document !== "undefined" && !!document.fullscreenElement,
  );
  const [canFullscreen] = React.useState(
    () => typeof document !== "undefined" && document.fullscreenEnabled,
  );
  React.useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  return { fullscreen, canFullscreen };
};

const useDismiss = (
  ref: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  close: () => void,
) => {
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [ref, open, close]);
};

function ZoomMenu({
  state,
  api,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  onClose: () => void;
}) {
  return (
    <div className="board-zoom-menu" role="menu">
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          api.viewport.zoomBy(1 / 1.2);
          onClose();
        }}
      >
        {MinusIcon}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          api.viewport.zoomBy(1.2);
          onClose();
        }}
      >
        {PlusIcon}
      </button>
      <span className="board-view-menu-sep" />
      {[0.5, 1, 2].map(zoom => (
        <button
          type="button"
          role="menuitemradio"
          aria-checked={Math.abs(state.viewport.zoom - zoom) < 0.01}
          key={zoom}
          onClick={() => {
            api.viewport.zoomTo(zoom);
            onClose();
          }}
        >
          <span>{Math.round(zoom * 100)}%</span>
        </button>
      ))}
    </div>
  );
}

function ZoomControl({
  state,
  api,
  open,
  onToggle,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  return (
    <div className="board-zoom-group">
      <button
        type="button"
        className="board-zoom-trigger"
        aria-label="Zoom"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
      >
        <BoardZoom className="board-zoom-trigger-value" />
        <span className="board-zoom-caret" aria-hidden="true" />
      </button>
      {open ? <ZoomMenu state={state} api={api} onClose={onClose} /> : null}
    </div>
  );
}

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

type MenuContext = ViewProps & { onClose: () => void };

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

function ViewMenu(props: MenuContext) {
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

function FitButton({ api }: { api: BoardApi }) {
  return (
    <button
      type="button"
      className="board-zoom-fit"
      aria-label="Fit board"
      title="Fit board (⇧1)"
      onClick={() => api.fitAll()}
    >
      {FitIcon}
    </button>
  );
}

function ThemeButton({ state, api }: Pick<ViewProps, "state" | "api">) {
  const label = state.theme === "dark" ? "Use light mode" : "Use dark mode";
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label={label}
      title={label}
      onClick={() => api.toggleTheme()}
    >
      {state.theme === "dark" ? SunIcon : MoonIcon}
    </button>
  );
}

function FullscreenButton({
  fullscreen,
  canFullscreen,
}: {
  fullscreen: boolean;
  canFullscreen: boolean;
}) {
  if (!canFullscreen) return null;
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      title={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      onClick={toggleFullscreenMode}
    >
      {fullscreen ? ExitFullscreenIcon : FullscreenIcon}
    </button>
  );
}

function MoreButton({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label="More board actions"
      aria-haspopup="menu"
      aria-expanded={open}
      title="More actions"
      onClick={onToggle}
    >
      {MoreIcon}
    </button>
  );
}

export function ZoomBar(props: ViewProps) {
  const { state, api } = props;
  const [viewMenu, setViewMenu] = React.useState(false);
  const [zoomMenu, setZoomMenu] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const { fullscreen, canFullscreen } = useFullscreen();
  useDismiss(ref, viewMenu || zoomMenu, () => {
    setViewMenu(false);
    setZoomMenu(false);
  });
  return (
    <div
      ref={ref}
      className="board-zoom"
      role="group"
      aria-label="Zoom and view"
    >
      <ZoomControl
        state={state}
        api={api}
        open={zoomMenu}
        onToggle={() => setZoomMenu(open => !open)}
        onClose={() => setZoomMenu(false)}
      />
      <FitButton api={api} />
      <span className="board-sel-divider" />
      <ThemeButton state={state} api={api} />
      <FullscreenButton fullscreen={fullscreen} canFullscreen={canFullscreen} />
      <span className="board-sel-divider" />
      <MoreButton open={viewMenu} onToggle={() => setViewMenu(open => !open)} />
      {viewMenu ? (
        <div onPointerDown={event => event.stopPropagation()}>
          <ViewMenu {...props} onClose={() => setViewMenu(false)} />
        </div>
      ) : null}
    </div>
  );
}
