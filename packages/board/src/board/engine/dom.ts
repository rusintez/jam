import type { BoardDoc } from "../model";
import { snap } from "./geometry";

export const objectAtPoint = (clientX: number, clientY: number) => {
  const element = document.elementFromPoint(clientX, clientY);
  const host = element?.closest("[data-object-id]");
  return host?.getAttribute("data-object-id") ?? null;
};

export const focusCode = () => {
  const editor = document.querySelector<HTMLElement>(
    ".board-object[data-editing] .board-editor",
  );
  const code = editor?.querySelector("pre code");
  if (!editor || !code) return false;
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(code);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return true;
};

export const pruneGroups = (
  groups: BoardDoc["groups"] = [],
  removed: Set<string>,
) =>
  groups
    .map(group => ({
      ...group,
      objectIds: group.objectIds.filter(item => !removed.has(item)),
    }))
    .filter(group => group.objectIds.length > 1);

export const snapImageSize = (width: number, height: number) => ({
  width: Math.max(40, snap(width)),
  height: Math.max(40, snap(height)),
});

export const suppressNextClick = () => {
  const stop = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    window.removeEventListener("click", stop, true);
  };
  window.addEventListener("click", stop, true);
  window.setTimeout(() => {
    window.removeEventListener("click", stop, true);
  }, 0);
};
