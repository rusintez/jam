import * as React from "react";
import type { Command } from "./types";

type DialogProps = {
  query: string;
  setQuery: (value: string) => void;
  activeIndex: number;
  setActive: React.Dispatch<React.SetStateAction<number>>;
  filtered: Command[];
  inputRef: React.RefObject<HTMLInputElement | null>;
  listRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onExecute: (command: Command | undefined) => void;
};

function CommandInput({
  query,
  setQuery,
  activeIndex,
  setActive,
  filtered,
  inputRef,
  onClose,
  onExecute,
}: DialogProps) {
  return (
    <input
      ref={inputRef}
      className="board-command-input"
      value={query}
      placeholder="Search actions…"
      aria-label="Search actions"
      onChange={event => {
        setQuery(event.target.value);
        setActive(0);
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setActive(current =>
            filtered.length
              ? (Math.min(current, filtered.length - 1) + 1) % filtered.length
              : 0,
          );
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          setActive(current =>
            filtered.length
              ? (Math.min(current, filtered.length - 1) - 1 + filtered.length) %
                filtered.length
              : 0,
          );
        } else if (event.key === "Enter") {
          event.preventDefault();
          onExecute(filtered[activeIndex]);
        } else if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    />
  );
}

function CommandList({
  filtered,
  activeIndex,
  setActive,
  listRef,
  query,
  onExecute,
}: DialogProps) {
  return (
    <div className="board-command-list" ref={listRef} role="listbox">
      {filtered.length ? (
        filtered.map((command, index) => (
          <React.Fragment key={command.id}>
            {index === 0 || filtered[index - 1]?.group !== command.group ? (
              <div className="board-command-section-title">{command.group}</div>
            ) : null}
            <button
              type="button"
              className="board-command-item"
              data-command-index={index}
              data-active={index === activeIndex ? "" : undefined}
              role="option"
              aria-selected={index === activeIndex}
              onPointerEnter={() => setActive(index)}
              onClick={() => onExecute(command)}
            >
              <span className="board-command-icon">{command.icon}</span>
              <span className="board-command-label">{command.label}</span>
              {command.hint ? (
                <kbd className="board-command-hint">{command.hint}</kbd>
              ) : null}
            </button>
          </React.Fragment>
        ))
      ) : (
        <div className="board-command-empty">
          No actions match “{query.trim()}”
        </div>
      )}
    </div>
  );
}

export function CommandDialog(props: DialogProps) {
  return (
    <div
      className="board-command-backdrop"
      onPointerDown={event => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      <div
        className="board-command"
        role="dialog"
        aria-modal="true"
        aria-label="Board commands"
        onPointerDown={event => event.stopPropagation()}
      >
        <CommandInput {...props} />
        <CommandList {...props} />
        <div className="board-command-footer">
          <span>↑↓ navigate</span>
          <span>↵ run</span>
          <span>esc close</span>
          <span className="board-command-brand">⌘K</span>
        </div>
      </div>
    </div>
  );
}
