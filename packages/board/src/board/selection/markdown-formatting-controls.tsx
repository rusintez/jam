import * as React from "react";
import {
  applyMarkdownCommand,
  type MarkdownCommand,
} from "./markdown-edit-actions";

type IMarkdownButton = {
  command: MarkdownCommand;
  label: string;
  title: string;
  className?: string;
};

const BUTTONS: IMarkdownButton[] = [
  { command: "bold", label: "B", title: "Markdown bold" },
  { command: "italic", label: "I", title: "Markdown italic" },
  { command: "code", label: "</>", title: "Markdown inline code" },
  { command: "link", label: "↗", title: "Markdown link" },
  { command: "bullet", label: "•", title: "Markdown bulleted list" },
  {
    command: "ordered",
    label: "1.",
    title: "Markdown numbered list",
    className: "board-format-numbered",
  },
];

export const MarkdownFormattingControls = () => (
  <>
    {BUTTONS.map(button => (
      <button
        key={button.command}
        type="button"
        className={`board-format-btn ${button.className ?? ""}`.trim()}
        aria-label={button.title}
        title={button.title}
        onPointerDown={event => {
          event.preventDefault();
          applyMarkdownCommand(button.command);
        }}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            applyMarkdownCommand(button.command);
          }
        }}
      >
        {button.label}
      </button>
    ))}
    <span className="board-sel-divider" />
  </>
);
