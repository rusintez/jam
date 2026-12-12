import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { CommentIcon } from "./../comments";
import { IconGlyph, ImageIcon, TOOL_ICON } from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;
type Tool = BoardState["tool"];

type ToolbarProps = {
  state: BoardState;
  api: BoardApi;
  readOnly: boolean;
  canComment: boolean;
  commentMode: boolean;
  onSearchImages: () => void;
  onSearchIcons: () => void;
  onToggleComment: () => void;
  onExitComment: () => void;
};

export const SHAPE_TOOLS = [
  { tool: "rect" as const, label: "Rectangle", shortcut: "R" },
  { tool: "ellipse" as const, label: "Ellipse", shortcut: "O" },
  { tool: "diamond" as const, label: "Diamond", shortcut: "D" },
];

const BASIC_TOOLS = [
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

function BasicTools({
  state,
  chooseTool,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
}) {
  return (
    <>
      {BASIC_TOOLS.map((tool, index) => (
        <React.Fragment key={tool.tool}>
          {index === 2 ? <span className="board-tools-divider" /> : null}
          <ToolButton
            {...tool}
            active={state.tool === tool.tool}
            onClick={() => chooseTool(tool.tool)}
          />
        </React.Fragment>
      ))}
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

function ShapeMenu({
  state,
  chooseTool,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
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

function TextSectionTools({
  state,
  chooseTool,
}: {
  state: BoardState;
  chooseTool: (tool: Tool) => void;
}) {
  return (
    <>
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
    </>
  );
}

function SearchTools({
  onSearchImages,
  onSearchIcons,
  onExitComment,
}: Pick<ToolbarProps, "onSearchImages" | "onSearchIcons" | "onExitComment">) {
  return (
    <>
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
    </>
  );
}

function CommentTool({
  canComment,
  commentMode,
  onToggleComment,
}: Pick<ToolbarProps, "canComment" | "commentMode" | "onToggleComment">) {
  if (!canComment) return null;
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

function InsertTools(
  props: ToolbarProps & { chooseTool: (tool: Tool) => void },
) {
  return (
    <>
      <TextSectionTools state={props.state} chooseTool={props.chooseTool} />
      <SearchTools {...props} />
      <CommentTool {...props} />
    </>
  );
}

export function Toolbar(props: ToolbarProps) {
  const { state, api, readOnly, canComment, commentMode } = props;
  const chooseTool = (tool: Tool) => {
    props.onExitComment();
    api.setTool(tool);
  };
  if (readOnly) {
    if (!canComment) return null;
    return (
      <div className="board-tools" role="toolbar" aria-label="Board tools">
        <button
          type="button"
          className="board-tool board-comment-tool"
          aria-label="Comment"
          aria-pressed={commentMode}
          title="Comment"
          onClick={props.onToggleComment}
        >
          <CommentIcon />
        </button>
      </div>
    );
  }
  return (
    <div className="board-tools" role="toolbar" aria-label="Board tools">
      <BasicTools state={state} chooseTool={chooseTool} />
      <ShapeMenu state={state} chooseTool={chooseTool} />
      <InsertTools {...props} chooseTool={chooseTool} />
    </div>
  );
}
