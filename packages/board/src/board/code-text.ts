/** Reads editable/preformatted code, turning embedded blocks and <br>s into newlines. */
export function readCodeText(root: Node, trimTrailing = false) {
  let text = "";
  const isBlock = (element: Element) =>
    element.tagName === "DIV" ||
    element.tagName === "P" ||
    element.tagName === "LI";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue ?? "";
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    if (element.tagName === "BR") {
      const parent = element.parentElement;
      if (parent && isBlock(parent) && !(parent.textContent ?? "").trim()) {
        return;
      }
      text += "\n";
      return;
    }
    if (isBlock(element)) {
      if (text) text += "\n";
      for (const child of Array.from(element.childNodes)) walk(child);
      return;
    }
    for (const child of Array.from(element.childNodes)) walk(child);
  };
  walk(root);
  let clean = text.replace(/\u200b/g, "");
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
