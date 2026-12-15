import * as React from "react";

export function BoardTitle({
  title,
  readOnly,
  onTitleChange,
}: {
  title: string;
  readOnly: boolean;
  onTitleChange: (title: string) => void;
}) {
  const commit = (element: HTMLSpanElement) => {
    const next = element.textContent?.trim() ?? "";
    if (!next) {
      element.textContent = title;
      return;
    }
    onTitleChange(next);
  };
  return (
    <span
      className="board-title"
      contentEditable={!readOnly}
      suppressContentEditableWarning
      spellCheck={false}
      role={readOnly ? undefined : "textbox"}
      tabIndex={readOnly ? undefined : 0}
      aria-label="Board title"
      title={readOnly ? title : "Rename board"}
      onBlur={event => commit(event.currentTarget)}
      onKeyDown={event => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.currentTarget.textContent = title;
          event.currentTarget.blur();
        }
      }}
    >
      {title}
    </span>
  );
}
