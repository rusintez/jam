import * as React from "react";
import { codeBlockHeight, countCodeLines, readCodeText } from "../../code-text";
import { normalizeCodeBlocks, syncCodeGutters } from "../code-dom";
import type { BoardApi, BoardObjectModel, EditorRef } from "./types";

export const editorPadding = (object: BoardObjectModel) =>
  object.kind === "sticky" ? 20 : object.kind === "text" ? 0 : 16;

export const onlyCode = (element: HTMLElement, pre: Element) =>
  !Array.from(element.childNodes).some(node => {
    if (node === pre) return false;
    if (node.nodeType === Node.TEXT_NODE) {
      return !!(node.nodeValue ?? "").trim();
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const child = node as HTMLElement;
    return !!child.textContent?.trim() || !!child.querySelector("pre");
  });

export const useCodeFit = (id: string, api: BoardApi) =>
  React.useCallback(
    (element: HTMLElement) => {
      const pre = element.querySelector("pre");
      const code = pre?.querySelector(":scope > code");
      if (!pre || !code) return;
      const count = countCodeLines(readCodeText(code, false));
      api.fitCodeHeight(
        id,
        onlyCode(element, pre) ? codeBlockHeight(count) : element.scrollHeight,
      );
    },
    [api, id],
  );

export const selectEditorContents = (element: HTMLElement) => {
  const range = document.createRange();
  const code = element.querySelector("pre code");
  if (code) range.selectNodeContents(code);
  else range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

export function useEditorMount(ref: EditorRef, object: BoardObjectModel) {
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (object.html) element.innerHTML = object.html;
    else element.innerText = object.text;
    normalizeCodeBlocks(element);
    element.focus({ preventScroll: true });
    selectEditorContents(element);
    // Only on the first render of the editor.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, []);
}

export function useEditorCodeSync(
  ref: EditorRef,
  fitCode: (element: HTMLElement) => void,
) {
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const sync = () => {
      observer.disconnect();
      const hasCode = !!element.querySelector("pre");
      element.classList.toggle("board-editor--code", hasCode);
      syncCodeGutters(element, true);
      if (hasCode) fitCode(element);
      observer.takeRecords();
      observer.observe(element, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    };
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    });
    sync();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
    // The editor element is stable for the lifetime of this effect.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [fitCode]);
}
