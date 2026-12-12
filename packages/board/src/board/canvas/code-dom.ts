import { readCodeText } from "../code-text";

const lineNumbers = (code: HTMLElement) => {
  const raw = readCodeText(code, false);
  const count = raw === "" ? 1 : raw.split("\n").length;
  return Array.from({ length: count }, (_, index) => String(index + 1)).join(
    "\n",
  );
};

const ensureGutter = (pre: HTMLPreElement, edit: boolean) => {
  const selector = edit
    ? ":scope > .board-code-lines--edit"
    : ":scope > .board-code-lines";
  let gutter = pre.querySelector(selector) as HTMLElement | null;
  if (gutter) return gutter;
  gutter = document.createElement("span");
  gutter.className = edit
    ? "board-code-lines board-code-lines--edit"
    : "board-code-lines";
  if (edit) gutter.setAttribute("contenteditable", "false");
  gutter.setAttribute("aria-hidden", "true");
  pre.prepend(gutter);
  return gutter;
};

export const syncCodeGutters = (root: HTMLElement, edit = false) => {
  for (const pre of Array.from(root.querySelectorAll("pre"))) {
    const code = pre.querySelector(":scope > code") as HTMLElement | null;
    if (!code) continue;
    pre.classList.add("board-code-block");
    const gutter = ensureGutter(pre as HTMLPreElement, edit);
    const next = lineNumbers(code);
    if (gutter.textContent !== next) gutter.textContent = next;
  }
};

export const normalizeCodeBlocks = (element: HTMLElement) => {
  for (const pre of Array.from(element.querySelectorAll("pre"))) {
    const codes = Array.from(
      pre.querySelectorAll(":scope > code"),
    ) as HTMLElement[];
    if (codes.length < 2) continue;
    codes[0].textContent = codes.map(code => readCodeText(code)).join("\n");
    codes.slice(1).forEach(code => code.remove());
  }
};
