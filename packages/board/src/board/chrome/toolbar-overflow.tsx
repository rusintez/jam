import * as React from "react";
import { CommentIcon } from "../comments";
import { IconGlyph, ImageIcon, TOOL_ICON } from "../icons/icons";
import type { BottomToolId } from "./bottom-layout";
import { SHAPE_TOOLS } from "./toolbar-items";
import type { Tool, ToolbarProps } from "./toolbar-types";

const TOOL_LABEL: Record<BottomToolId, string> = {
  select: "Select",
  hand: "Hand",
  sticky: "Sticky note",
  shape: "Shape",
  text: "Text",
  section: "Section",
  images: "Search images",
  icons: "Insert icon",
  comment: "Comment",
};

const TOOL_ICON_FOR: Record<BottomToolId, React.ReactNode> = {
  select: TOOL_ICON.select,
  hand: TOOL_ICON.hand,
  sticky: TOOL_ICON.sticky,
  shape: TOOL_ICON.rect,
  text: TOOL_ICON.text,
  section: TOOL_ICON.section,
  images: ImageIcon,
  icons: IconGlyph,
  comment: <CommentIcon />,
};

const overflowItems = (tools: readonly BottomToolId[], canComment: boolean) =>
  tools.flatMap(tool => {
    if (tool === "shape") {
      return SHAPE_TOOLS.map(item => ({
        id: item.tool as BottomToolId | Tool,
        label: item.label,
        icon: TOOL_ICON[item.tool],
      }));
    }
    if (tool === "comment" && !canComment) return [];
    return [{ id: tool, label: TOOL_LABEL[tool], icon: TOOL_ICON_FOR[tool] }];
  });

const runOverflow = (
  props: ToolbarProps,
  id: BottomToolId | Tool,
  onClose: () => void,
) => {
  if (id === "comment") {
    props.onToggleComment();
    onClose();
    return;
  }
  props.onExitComment();
  if (id === "images") props.onSearchImages();
  else if (id === "icons") props.onSearchIcons();
  else props.api.setTool(id as Tool);
  onClose();
};

export function ToolbarOverflowItems({
  tools,
  onClose,
  ...props
}: ToolbarProps & { tools: readonly BottomToolId[]; onClose: () => void }) {
  return (
    <>
      {overflowItems(tools, props.canComment).map(item => (
        <button
          key={String(item.id)}
          type="button"
          role="menuitem"
          onClick={() => runOverflow(props, item.id, onClose)}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </>
  );
}
