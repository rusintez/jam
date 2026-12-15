import * as React from "react";
import { CODE_LANGUAGES } from "../code";
import { CodeIcon } from "../icons/icons";

type ICodeControlsProps = {
  inCode: boolean;
  language: string;
  menuOpen: boolean;
  onInsert: () => void;
  onToggleMenu: () => void;
};

export const CodeControls = ({
  inCode,
  language,
  menuOpen,
  onInsert,
  onToggleMenu,
}: ICodeControlsProps) => (
  <>
    <button
      type="button"
      className="board-format-btn"
      aria-label="Insert code block"
      title="Code block"
      onPointerDown={event => {
        event.preventDefault();
        onInsert();
      }}
    >
      {CodeIcon}
    </button>
    {inCode ? (
      <button
        type="button"
        className="board-code-lang"
        aria-label="Code language"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onPointerDown={event => {
          event.preventDefault();
          onToggleMenu();
        }}
      >
        {CODE_LANGUAGES.find(item => item.value === language)?.label ?? "Auto"}
        <span aria-hidden="true">▾</span>
      </button>
    ) : null}
  </>
);
