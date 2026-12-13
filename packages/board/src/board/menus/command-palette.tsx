/* Moved legacy command palette; split its command icon branches in a follow-up. */
/* oxlint-disable complexity, max-lines-per-function */
import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { buildCommands } from "./commands";
import { CapIcon, CommandColorDot, LineStyleIcon } from "./icons";
import {
  CodeIcon,
  CopyIcon,
  CutIcon,
  DownloadIcon,
  DuplicateIcon,
  EditIcon,
  FitIcon,
  GroupIcon,
  ImageIcon,
  LayerBackIcon,
  LayerDownIcon,
  LayerFrontIcon,
  LayerUpIcon,
  MinusIcon,
  MoonIcon,
  MoreIcon,
  PasteIcon,
  PlusIcon,
  RedoIcon,
  SelectAllIcon,
  ClearIcon,
  SunIcon,
  TOOL_ICON,
  TrashIcon,
  UndoIcon,
  UngroupIcon,
} from "../icons/icons";
import { ALIGN_OPTIONS } from "../selection/selection-view";
import { JOIN_OPTIONS } from "../connectors/menus";
import {
  COLORS,
  EDGE_COLORS,
  TEXT_COLORS,
  type ConnectorColor,
  type ShapeColorId,
  type StickerColorId,
  type TextColorId,
} from "../model";
import { CommandDialog } from "./command-dialog";
import type { Command } from "./types";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

// Moved command palette composition; split its hooks in a follow-up.
// oxlint-disable-next-line max-lines-per-function complexity
export function CommandPalette({
  open,
  onClose,
  state,
  api,
  onSearchImages,
  onSearchIcons,
}: {
  open: boolean;
  onClose: () => void;
  state: BoardState;
  api: BoardApi;
  onSearchImages: () => void;
  onSearchIcons: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const commands = buildCommands(state, api, onSearchImages, onSearchIcons);

  const commandIcon = (command: Command): React.ReactNode => {
    const { id } = command;
    if (id.startsWith("tool-")) return TOOL_ICON[id.slice(5)] ?? MoreIcon;
    if (id.startsWith("insert-")) {
      const kind = id.slice(7);
      if (kind === "code") return CodeIcon;
      if (kind === "image") return ImageIcon;
      return TOOL_ICON[kind] ?? MoreIcon;
    }
    if (id.startsWith("text-color-")) {
      return (
        <CommandColorDot
          background={TEXT_COLORS[id.slice(11) as TextColorId].ink}
        />
      );
    }
    if (id.startsWith("sticker-color-")) {
      return (
        <CommandColorDot
          background={COLORS[id.slice(14) as StickerColorId].fill}
        />
      );
    }
    if (id.startsWith("shape-color-")) {
      const color = COLORS[id.slice(12) as ShapeColorId];
      return <CommandColorDot background={color.fill} border={color.border} />;
    }
    if (id.startsWith("connector-color-")) {
      return (
        <CommandColorDot
          background={EDGE_COLORS[id.slice(16) as ConnectorColor].stroke}
        />
      );
    }
    const align = ALIGN_OPTIONS.find(option => id === `align-${option.value}`);
    if (align) return align.icon;
    if (id === "arrange-forward") return LayerUpIcon;
    if (id === "arrange-front") return LayerFrontIcon;
    if (id === "arrange-backward") return LayerDownIcon;
    if (id === "arrange-back") return LayerBackIcon;
    if (id === "group") return GroupIcon;
    if (id === "ungroup") return UngroupIcon;
    if (id === "undo") return UndoIcon;
    if (id === "redo") return RedoIcon;
    if (id === "duplicate") return DuplicateIcon;
    if (id === "copy") return CopyIcon;
    if (id === "cut") return CutIcon;
    if (id === "paste") return PasteIcon;
    if (id === "delete" || id === "connector-delete") return TrashIcon;
    if (id === "select-all") return SelectAllIcon;
    if (id === "deselect") return ClearIcon;
    if (id === "edit-selected") return EditIcon;
    if (id === "zoom-in") return PlusIcon;
    if (id === "zoom-out") return MinusIcon;
    if (id === "fit") return FitIcon;
    if (id === "theme") return state.theme === "dark" ? SunIcon : MoonIcon;
    if (id === "export") return DownloadIcon;
    if (id === "connector-straight") return JOIN_OPTIONS[0].icon;
    if (id === "connector-curve") return JOIN_OPTIONS[1].icon;
    if (id === "connector-elbow") return JOIN_OPTIONS[2].icon;
    if (id === "connector-solid") {
      return <LineStyleIcon dashed={false} />;
    }
    if (id === "connector-dashed") return <LineStyleIcon dashed />;
    if (id === "connector-caps-none") {
      return <CapIcon cap="none" side="start" />;
    }
    if (id === "connector-caps-arrows" || id === "connector-caps-end") {
      return <CapIcon cap="arrow" side="end" />;
    }
    return MoreIcon;
  };

  const withIcons = commands.map(command => ({
    ...command,
    icon: command.icon ?? commandIcon(command),
  }));
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? withIcons.filter(command =>
        `${command.label} ${command.group} ${command.keywords ?? ""} ${
          command.hint ?? ""
        }`
          .toLowerCase()
          .includes(needle),
      )
    : withIcons;
  const activeIndex = Math.min(active, Math.max(0, filtered.length - 1));

  React.useEffect(() => {
    if (!open) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setQuery("");
    // oxlint-disable-next-line react/set-state-in-effect
    setActive(0);
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const activeElement = listRef.current?.querySelector<HTMLElement>(
      `[data-command-index="${activeIndex}"]`,
    );
    activeElement?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  if (!open) return null;
  const execute = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    window.setTimeout(() => command.run(), 0);
  };
  return (
    <CommandDialog
      query={query}
      setQuery={setQuery}
      activeIndex={activeIndex}
      setActive={setActive}
      filtered={filtered}
      inputRef={inputRef}
      listRef={listRef}
      onClose={onClose}
      onExecute={execute}
    />
  );
}

// Moved legacy document status; split its sections in a follow-up.
// oxlint-disable-next-line max-lines-per-function complexity
