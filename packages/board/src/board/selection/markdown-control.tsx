import * as React from "react";

export const MarkdownControl = ({
  active,
  onToggle,
}: {
  active: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    className="board-sel-action board-markdown-action"
    aria-label="Markdown mode"
    aria-pressed={active}
    data-active={active ? "" : undefined}
    title={active ? "Switch to rich text" : "Edit as Markdown"}
    onClick={onToggle}
  >
    M<span aria-hidden="true">↓</span>
  </button>
);
