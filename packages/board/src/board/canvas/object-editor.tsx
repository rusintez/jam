import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import {
  alignOf,
  fontSizePx,
  KIND_LABEL,
  type BoardObject as BoardObjectModel,
} from "../model";
import { codeBlockHeight, countCodeLines, readCodeText } from "../code-text";
import { currentCodeElement } from "../code";
import { normalizeCodeBlocks, syncCodeGutters } from "./code-dom";
import { escapeAttribute, prepareImage } from "./image";
import { markdownToHtml } from "../markdown";

type BoardApi = TypesOf<typeof board>["api"];
type EditorRef = React.RefObject<HTMLDivElement | null>;

const onlyCode = (element: HTMLElement, pre: Element) =>
  !Array.from(element.childNodes).some(node => {
    if (node === pre) return false;
    if (node.nodeType === Node.TEXT_NODE) {
      return !!(node.nodeValue ?? "").trim();
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const child = node as HTMLElement;
    return !!child.textContent?.trim() || !!child.querySelector("pre");
  });

const useCodeFit = (id: string, api: BoardApi) =>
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

const selectEditorContents = (element: HTMLElement) => {
  const range = document.createRange();
  const code = element.querySelector("pre code");
  if (code) range.selectNodeContents(code);
  else range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

function useEditorMount(ref: EditorRef, object: BoardObjectModel) {
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (object.html) element.innerHTML = object.html;
    else element.innerText = object.text;
    normalizeCodeBlocks(element);
    element.focus();
    selectEditorContents(element);
    // Only on the first render of the editor.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, []);
}

function useEditorCodeSync(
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

const editorPadding = (object: BoardObjectModel) =>
  object.kind === "sticky" ? 20 : object.kind === "text" ? 0 : 16;

const commitText = (
  element: HTMLDivElement | null,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
  height?: number,
) => {
  const text = element?.innerText ?? object.text;
  const html = element?.innerHTML ?? "";
  api.commitText(id, text, html, height);
};

const commitEditor = (
  ref: EditorRef,
  committed: React.RefObject<boolean>,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
) => {
  if (committed.current) return;
  committed.current = true;
  const element = ref.current;
  const height = element
    ? element.scrollHeight + editorPadding(object) * 2
    : undefined;
  element
    ?.querySelectorAll(".board-code-lines--edit")
    .forEach(gutter => gutter.remove());
  commitText(element, id, object, api, height);
};

const handleInput = (
  event: React.FormEvent<HTMLDivElement>,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
  fitCode: (element: HTMLElement) => void,
) => {
  if (object.kind === "sticky") {
    api.fitStickyHeight(
      id,
      event.currentTarget.innerText,
      event.currentTarget.innerHTML,
    );
    return;
  }
  if (object.kind !== "text") return;
  if (event.currentTarget.querySelector("pre")) {
    if (object.autoWidth) api.setCodeBlockMode(id);
    fitCode(event.currentTarget);
    return;
  }
  if (object.autoWidth) {
    api.fitTextWidth(
      id,
      event.currentTarget.innerText,
      event.currentTarget.innerHTML,
    );
  }
};

const imageFiles = (event: React.ClipboardEvent<HTMLDivElement>) =>
  Array.from(event.clipboardData?.items ?? [])
    .filter(item => item.kind === "file" && item.type.startsWith("image/"))
    .map(item => item.getAsFile())
    .filter((file): file is File => !!file);

const insertImages = (
  event: React.ClipboardEvent<HTMLDivElement>,
  ref: EditorRef,
  files: File[],
) => {
  const selection = window.getSelection();
  const range = selection?.rangeCount
    ? selection.getRangeAt(0).cloneRange()
    : null;
  void Promise.all(files.map(prepareImage)).then(images => {
    const editor = ref.current;
    if (!editor) return;
    const valid = images.filter((image): image is string => !!image);
    if (!valid.length) return;
    editor.focus();
    if (range && selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const html = valid
      .map(
        (src, index) =>
          `<img src="${src}" alt="${escapeAttribute(files[index]?.name ?? "Pasted image")}" />`,
      )
      .join("");
    document.execCommand("insertHTML", false, html);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  });
  event.preventDefault();
};

const handlePaste = (
  event: React.ClipboardEvent<HTMLDivElement>,
  ref: EditorRef,
) => {
  const files = imageFiles(event);
  if (!files.length) return;
  insertImages(event, ref, files);
};

const insertCodeNewline = () => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const newline = document.createTextNode("\n");
  range.insertNode(newline);
  const tail = document.createTextNode("\u200b");
  newline.after(tail);
  range.setStart(tail, 0);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
};

const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
  event.stopPropagation();
  if (
    event.key === "Escape" ||
    (event.key === "Enter" && (event.metaKey || event.ctrlKey))
  ) {
    event.preventDefault();
    event.currentTarget.blur();
    return;
  }
  if (event.key === "Enter" && currentCodeElement()) {
    event.preventDefault();
    insertCodeNewline();
    event.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
  }
};

type SurfaceProps = {
  elementRef: EditorRef;
  object: BoardObjectModel;
  onBlur: React.FocusEventHandler<HTMLDivElement>;
  onInput: React.FormEventHandler<HTMLDivElement>;
  onPaste: React.ClipboardEventHandler<HTMLDivElement>;
  onKeyDown: React.KeyboardEventHandler<HTMLDivElement>;
};

function EditorSurface({ elementRef, object, ...handlers }: SurfaceProps) {
  return (
    <div
      ref={elementRef}
      className={`board-editor board-editor--${object.kind}`}
      style={{
        textAlign: alignOf(object),
        fontSize: fontSizePx(object),
        color:
          object.kind === "text" && object.textColor
            ? "var(--label-text, inherit)"
            : undefined,
      }}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      aria-multiline="true"
      aria-label={`${KIND_LABEL[object.kind]} text`}
      data-placeholder="Type something"
      onPointerDown={event => event.stopPropagation()}
      {...handlers}
    />
  );
}

function MarkdownPreview({
  value,
  kind,
}: {
  value: string;
  kind: BoardObjectModel["kind"];
}) {
  const html = React.useMemo(() => markdownToHtml(value), [value]);
  return (
    <div
      className={`board-text board-markdown-preview board-text--${kind === "sticky" ? "sticky" : "plain"}`}
      aria-label="Markdown preview"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function useMarkdownEditor(
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const committed = React.useRef(false);
  const [value, setValue] = React.useState(object.markdown ?? "");
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.setSelectionRange(value.length, value.length);
    // Only on the first render of the editor.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, []);
  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    const element = ref.current;
    const height = element
      ? element.scrollHeight + editorPadding(object) * 2
      : undefined;
    api.commitMarkdown(id, value, height);
  };
  return { ref, value, setValue, commit };
}

function MarkdownEditor({
  id,
  object,
  api,
}: {
  id: string;
  object: BoardObjectModel;
  api: BoardApi;
}) {
  const { ref, value, setValue, commit } = useMarkdownEditor(id, object, api);
  return (
    <div className="board-markdown-editor">
      <textarea
        ref={ref}
        className={`board-editor board-editor--${object.kind} board-editor--markdown`}
        value={value}
        onChange={event => setValue(event.target.value)}
        aria-label={`${KIND_LABEL[object.kind]} Markdown`}
        spellCheck={false}
        placeholder="Markdown…"
        onPointerDown={event => event.stopPropagation()}
        onBlur={commit}
        onKeyDown={event => {
          event.stopPropagation();
          if (
            event.key === "Escape" ||
            (event.key === "Enter" && (event.metaKey || event.ctrlKey))
          ) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      <MarkdownPreview value={value} kind={object.kind} />
    </div>
  );
}

export function ObjectEditor({
  id,
  object,
  api,
}: {
  id: string;
  object: BoardObjectModel;
  api: BoardApi;
}) {
  const elementRef = React.useRef<HTMLDivElement>(null);
  const committed = React.useRef(false);
  const fitCode = useCodeFit(id, api);
  useEditorMount(elementRef, object);
  useEditorCodeSync(elementRef, fitCode);
  if (object.markdown !== undefined) {
    return <MarkdownEditor id={id} object={object} api={api} />;
  }
  const commit = () => commitEditor(elementRef, committed, id, object, api);
  return (
    <EditorSurface
      elementRef={elementRef}
      object={object}
      onBlur={event => {
        const next = event.relatedTarget;
        if (next instanceof HTMLElement && next.closest(".board-link-popover"))
          return;
        commit();
      }}
      onInput={event => handleInput(event, id, object, api, fitCode)}
      onPaste={event => handlePaste(event, elementRef)}
      onKeyDown={handleKeyDown}
    />
  );
}
