import * as React from "react";
import { KIND_LABEL } from "../../model";
import { editorPadding } from "./hooks";
import { MarkdownPreview } from "./surface";
import type { BoardApi, BoardObjectModel } from "./types";

export function useMarkdownEditor(
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const committed = React.useRef(false);
  const [value, setValue] = React.useState(object.markdown ?? "");
  React.useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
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

export function MarkdownEditor({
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
