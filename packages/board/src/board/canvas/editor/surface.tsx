import * as React from "react";
import {
  alignOf,
  fontSizePx,
  KIND_LABEL,
  type BoardObject as BoardObjectModel,
} from "../../model";
import { markdownToHtml } from "../../markdown";
import type { EditorRef } from "./types";

type SurfaceProps = {
  elementRef: EditorRef;
  object: BoardObjectModel;
  onBlur: React.FocusEventHandler<HTMLDivElement>;
  onInput: React.FormEventHandler<HTMLDivElement>;
  onPaste: React.ClipboardEventHandler<HTMLDivElement>;
  onKeyDown: React.KeyboardEventHandler<HTMLDivElement>;
};

export function EditorSurface({
  elementRef,
  object,
  ...handlers
}: SurfaceProps) {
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

export function MarkdownPreview({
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
