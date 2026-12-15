import * as React from "react";
import { CommentIcon } from "../comments";
import { IconGlyph, ImageIcon, TOOL_ICON } from "../icons/icons";
import type { BottomToolId } from "./bottom-layout";
import type { BoardState, Tool, ToolbarProps } from "./toolbar-types";

export const SHAPE_TOOLS = [
  { tool: "rect" as const, label: "Rectangle", shortcut: "R" },
  { tool: "ellipse" as const, label: "Ellipse", shortcut: "O" },
  { tool: "diamond" as const, label: "Diamond", shortcut: "D" },
];

export const BASIC_TOOLS = [
  { tool: "select" as const, label: "Select", shortcut: "V" },
  { tool: "hand" as const, label: "Hand", shortcut: "H" },
  { tool: "sticky" as const, label: "Sticky note", shortcut: "S" },
];

function ToolButton({
  tool,
  label,
  shortcut,
  active,
  onClick,
}: {
  tool: Tool;
  label: string;
  shortcut: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="board-tool"
      aria-label={`${label} (${shortcut})`}
      aria-pressed={active}
      title={`${label} (${shortcut})`}
      onClick={onClick}
    >
      {TOOL_ICON[tool]}
    </button>
  );
}

export function BasicTools({
  state,
  chooseTool,
  visible,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
  visible: ReadonlySet<BottomToolId>;
}) {
  return (
    <>
      {BASIC_TOOLS.map(tool => {
        if (!visible.has(tool.tool)) return null;
        const showDivider =
          tool.tool === "sticky" &&
          (visible.has("select") || visible.has("hand"));
        return (
          <React.Fragment key={tool.tool}>
            {showDivider ? <span className="board-tools-divider" /> : null}
            <ToolButton
              {...tool}
              active={state.tool === tool.tool}
              onClick={() => chooseTool(tool.tool)}
            />
          </React.Fragment>
        );
      })}
    </>
  );
}

function ShapeOptions({
  state,
  chooseTool,
  close,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
  close: () => void;
}) {
  return (
    <div className="board-shape-menu" role="menu">
      {SHAPE_TOOLS.map(item => (
        <button
          key={item.tool}
          type="button"
          className="board-tool"
          role="menuitemradio"
          aria-checked={state.tool === item.tool}
          aria-label={`${item.label} (${item.shortcut})`}
          title={`${item.label} (${item.shortcut})`}
          onClick={() => {
            chooseTool(item.tool);
            close();
          }}
        >
          {TOOL_ICON[item.tool]}
        </button>
      ))}
    </div>
  );
}

export function ShapeMenu({
  state,
  chooseTool,
  visible,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
  visible: ReadonlySet<BottomToolId>;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const active = SHAPE_TOOLS.some(item => item.tool === state.tool);
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);
  if (!visible.has("shape")) return null;
  return (
    <div ref={ref} className="board-tool-group">
      <button
        type="button"
        className="board-tool board-tool--shape"
        aria-label="Shape tools"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={active}
        title="Shape (R, O, D)"
        onClick={() => setOpen(value => !value)}
      >
        {active ? TOOL_ICON[state.tool] : TOOL_ICON.rect}
        <span className="board-tool-caret" aria-hidden="true" />
      </button>
      {open ? (
        <ShapeOptions
          state={state}
          chooseTool={chooseTool}
          close={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

export function TextSectionTools({
  state,
  chooseTool,
  visible,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
  visible: ReadonlySet<BottomToolId>;
}) {
  if (!visible.has("text") && !visible.has("section")) return null;
  return (
    <>
      {visible.has("text") ? (
        <button
          type="button"
          className="board-tool"
          aria-label="Text (T)"
          aria-pressed={state.tool === "text"}
          title="Text (T)"
          onClick={() => chooseTool("text")}
        >
          {TOOL_ICON.text}
        </button>
      ) : null}
      {visible.has("section") ? (
        <button
          type="button"
          className="board-tool"
          aria-label="Section (F)"
          aria-pressed={state.tool === "section"}
          title="Section (F)"
          onClick={() => chooseTool("section")}
        >
          {TOOL_ICON.section}
        </button>
      ) : null}
    </>
  );
}

export function SearchTools({
  visible,
  onSearchImages,
  onSearchIcons,
  onExitComment,
}: Pick<ToolbarProps, "onSearchImages" | "onSearchIcons" | "onExitComment"> & {
  visible: ReadonlySet<BottomToolId>;
}) {
  if (!visible.has("images") && !visible.has("icons")) return null;
  return (
    <>
      {visible.has("images") ? (
        <button
          type="button"
          className="board-tool"
          aria-label="Search images"
          title="Search images"
          onClick={() => {
            onExitComment();
            onSearchImages();
          }}
        >
          {ImageIcon}
        </button>
      ) : null}
      {visible.has("icons") ? (
        <button
          type="button"
          className="board-tool"
          aria-label="Insert icon"
          title="Insert icon"
          onClick={() => {
            onExitComment();
            onSearchIcons();
          }}
        >
          {IconGlyph}
        </button>
      ) : null}
    </>
  );
}

export function CommentTool({
  canComment,
  commentMode,
  onToggleComment,
  visible,
}: Pick<ToolbarProps, "canComment" | "commentMode" | "onToggleComment"> & {
  visible: ReadonlySet<BottomToolId>;
}) {
  if (!canComment || !visible.has("comment")) return null;
  return (
    <button
      type="button"
      className="board-tool board-comment-tool"
      aria-label="Comment"
      aria-pressed={commentMode}
      title="Comment"
      onClick={onToggleComment}
    >
      <CommentIcon />
    </button>
  );
}
