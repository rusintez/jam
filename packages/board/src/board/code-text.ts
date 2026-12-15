/** Reads editable/preformatted code, turning embedded blocks and <br>s into newlines. */
const isBlock = (element: Element) =>
  element.tagName === "DIV" ||
  element.tagName === "P" ||
  element.tagName === "LI";

type IWalkText = { text: string };

const walkChildren = (parent: Node, state: IWalkText) => {
  for (const child of Array.from(parent.childNodes)) walkNode(child, state);
};

const skippedLineBreak = (element: HTMLElement) => {
  const parent = element.parentElement;
  if (!parent || !isBlock(parent)) return false;
  return !(parent.textContent ?? "").trim();
};

const walkBlock = (element: HTMLElement, state: IWalkText) => {
  if (state.text) state.text += "\n";
  walkChildren(element, state);
};

const walkNode = (node: Node, state: IWalkText) => {
  if (node.nodeType === Node.TEXT_NODE) {
    state.text += node.nodeValue ?? "";
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const element = node as HTMLElement;
  if (element.tagName === "BR") {
    if (!skippedLineBreak(element)) state.text += "\n";
    return;
  }
  if (isBlock(element)) {
    walkBlock(element, state);
    return;
  }
  walkChildren(element, state);
};

export function readCodeText(root: Node, trimTrailing = false) {
  const state: IWalkText = { text: "" };
  walkNode(root, state);
  let clean = state.text.replace(/\u200b/g, "");
  const hasBlock = Array.from(root.childNodes).some(
    node => node.nodeType === Node.ELEMENT_NODE && isBlock(node as Element),
  );
  if (!hasBlock && clean === "\n") clean = "";
  return trimTrailing ? clean.replace(/\n+$/, "") : clean;
}

export const CODE_LINE_HEIGHT = 19.375;
export const CODE_BLOCK_CHROME = 22;

export function countCodeLines(text: string) {
  return text === "" ? 1 : text.split(/\r?\n/).length;
}

export function codeBlockHeight(lineCount: number) {
  return Math.ceil(lineCount * CODE_LINE_HEIGHT + CODE_BLOCK_CHROME);
}
