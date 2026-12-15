import * as React from "react";
import { useEditorMount, useEditorCodeSync, useCodeFit } from "./editor/hooks";
import {
  commitEditor,
  handleInput,
  handlePaste,
  handleKeyDown,
} from "./editor/actions";
import { EditorSurface } from "./editor/surface";
import { MarkdownEditor } from "./editor/markdown-editor";
import type { BoardApi, BoardObjectModel } from "./editor/types";

export type { BoardApi, BoardObjectModel, EditorRef } from "./editor/types";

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
