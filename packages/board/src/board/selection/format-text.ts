export type TextFormatCommand =
  | "bold"
  | "italic"
  | "underline"
  | "insertUnorderedList"
  | "insertOrderedList";

export const formatTextCommand = (command: TextFormatCommand) => {
  document.execCommand("styleWithCSS", false, "false");
  document.execCommand(command);
};
