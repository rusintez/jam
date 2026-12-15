import * as React from "react";
import { formatTextCommand, type TextFormatCommand } from "./format-text";

type IFormatButtonProps = {
  command: TextFormatCommand;
  label: string;
  title: string;
};

const FORMAT_BUTTONS: IFormatButtonProps[] = [
  { command: "bold", label: "B", title: "Bold" },
  { command: "italic", label: "I", title: "Italic" },
  { command: "underline", label: "U", title: "Underline" },
];

const formatStyle = (command: TextFormatCommand) => ({
  fontWeight: command === "bold" ? 700 : 400,
  fontStyle: command === "italic" ? "italic" : "normal",
  textDecoration: command === "underline" ? "underline" : "none",
});

const FormatButton = ({ command, label, title }: IFormatButtonProps) => (
  <button
    type="button"
    className="board-format-btn"
    aria-label={title}
    title={title}
    style={formatStyle(command)}
    onPointerDown={event => {
      event.preventDefault();
      formatTextCommand(command);
    }}
    onKeyDown={event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        formatTextCommand(command);
      }
    }}
  >
    {label}
  </button>
);

const ListButton = ({
  command,
  label,
  title,
  className,
}: IFormatButtonProps & { className?: string }) => (
  <button
    type="button"
    className={className}
    aria-label={title}
    title={title}
    onPointerDown={event => {
      event.preventDefault();
      formatTextCommand(command);
    }}
  >
    {label}
  </button>
);

export const FormattingControls = () => (
  <>
    {FORMAT_BUTTONS.map(button => (
      <FormatButton key={button.command} {...button} />
    ))}
    <ListButton
      command="insertUnorderedList"
      label="•"
      title="Bulleted list"
      className="board-format-btn"
    />
    <ListButton
      command="insertOrderedList"
      label="1."
      title="Numbered list"
      className="board-format-btn board-format-numbered"
    />
  </>
);
