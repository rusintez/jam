import type * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import { board } from "../board";
import { ALIGN_OPTIONS } from "../selection/selection-view";
import { JOIN_OPTIONS } from "../connectors/menus";
import { CapIcon, CommandColorDot, LineStyleIcon } from "./icons";
import {
  ClearIcon,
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
  SunIcon,
  TOOL_ICON,
  TrashIcon,
  UndoIcon,
  UngroupIcon,
} from "../icons/icons";
import {
  COLORS,
  EDGE_COLORS,
  TEXT_COLORS,
  type ConnectorColor,
  type ShapeColorId,
  type StickerColorId,
  type TextColorId,
} from "../model";
import type { Command } from "./types";

type BoardState = StateOf<typeof board, "root">;

const ACTION_ICONS: Record<string, React.ReactNode> = {
  "arrange-forward": LayerUpIcon,
  "arrange-front": LayerFrontIcon,
  "arrange-backward": LayerDownIcon,
  "arrange-back": LayerBackIcon,
  group: GroupIcon,
  ungroup: UngroupIcon,
  undo: UndoIcon,
  redo: RedoIcon,
  duplicate: DuplicateIcon,
  copy: CopyIcon,
  cut: CutIcon,
  paste: PasteIcon,
  delete: TrashIcon,
  "connector-delete": TrashIcon,
  "select-all": SelectAllIcon,
  deselect: ClearIcon,
  "edit-selected": EditIcon,
  "zoom-in": PlusIcon,
  "zoom-out": MinusIcon,
  fit: FitIcon,
  export: DownloadIcon,
};

function colorIcon(id: string) {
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
  return null;
}

const CONNECTOR_ICONS: Record<string, React.ReactNode> = {
  "connector-straight": JOIN_OPTIONS[0]?.icon,
  "connector-curve": JOIN_OPTIONS[1]?.icon,
  "connector-elbow": JOIN_OPTIONS[2]?.icon,
  "connector-solid": <LineStyleIcon dashed={false} />,
  "connector-dashed": <LineStyleIcon dashed />,
  "connector-caps-none": <CapIcon cap="none" side="start" />,
  "connector-caps-arrows": <CapIcon cap="arrow" side="end" />,
  "connector-caps-end": <CapIcon cap="arrow" side="end" />,
};

function kindIcon(id: string) {
  if (id.startsWith("tool-")) return TOOL_ICON[id.slice(5)] ?? MoreIcon;
  if (!id.startsWith("insert-")) return null;
  const kind = id.slice(7);
  if (kind === "code") return CodeIcon;
  if (kind === "image") return ImageIcon;
  return TOOL_ICON[kind] ?? MoreIcon;
}

export function commandIcon(command: Command, state: BoardState) {
  const { id } = command;
  const kind = kindIcon(id);
  if (kind) return kind;
  const color = colorIcon(id);
  if (color) return color;
  const align = ALIGN_OPTIONS.find(option => id === `align-${option.value}`);
  if (align) return align.icon;
  const connector = CONNECTOR_ICONS[id];
  if (connector) return connector;
  if (id === "theme") return state.theme === "dark" ? SunIcon : MoonIcon;
  return ACTION_ICONS[id] ?? MoreIcon;
}
