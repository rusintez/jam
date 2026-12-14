export type MarkdownCommand =
  | "bold"
  | "italic"
  | "link"
  | "code"
  | "bullet"
  | "ordered";

const markdownEditor = () =>
  document.querySelector<HTMLTextAreaElement>(".board-editor--markdown");

const selectionFor = (textarea: HTMLTextAreaElement) => {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  return { start, end, selected: textarea.value.slice(start, end) };
};

const wrapSelection = (
  textarea: HTMLTextAreaElement,
  before: string,
  after: string,
  placeholder: string,
) => {
  const { start, end, selected } = selectionFor(textarea);
  const content = selected || placeholder;
  const inserted = `${before}${content}${after}`;
  textarea.value =
    textarea.value.slice(0, start) + inserted + textarea.value.slice(end);
  const contentStart = start + before.length;
  textarea.setSelectionRange(contentStart, contentStart + content.length);
};

const linkSelection = (textarea: HTMLTextAreaElement) => {
  const { start, end, selected } = selectionFor(textarea);
  const label = selected || "text";
  const inserted = `[${label}](https://)`;
  textarea.value =
    textarea.value.slice(0, start) + inserted + textarea.value.slice(end);
  const urlStart = start + label.length + 3;
  textarea.setSelectionRange(urlStart, urlStart + "https://".length);
};

const prefixLines = (textarea: HTMLTextAreaElement, ordered: boolean) => {
  const { start, end, selected } = selectionFor(textarea);
  const content = selected || "item";
  const lines = content.split("\n");
  const prefixed = lines
    .map((line, index) => `${ordered ? `${index + 1}. ` : "- "}${line}`)
    .join("\n");
  textarea.value =
    textarea.value.slice(0, start) + prefixed + textarea.value.slice(end);
  textarea.setSelectionRange(start, start + prefixed.length);
};

export function applyMarkdownCommand(
  command: MarkdownCommand,
  textarea = markdownEditor(),
) {
  if (!textarea) return;
  if (command === "bold") wrapSelection(textarea, "**", "**", "bold");
  else if (command === "italic") wrapSelection(textarea, "*", "*", "italic");
  else if (command === "code") wrapSelection(textarea, "`", "`", "code");
  else if (command === "link") linkSelection(textarea);
  else prefixLines(textarea, command === "ordered");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}
