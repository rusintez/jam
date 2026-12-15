import * as React from "react";
import { CODE_LANGUAGES } from "../code";

type ICodeLanguageMenuProps = {
  language: string;
  onSelect: (language: string) => void;
};

export const CodeLanguageMenu = ({
  language,
  onSelect,
}: ICodeLanguageMenuProps) => (
  <div
    className="board-code-menu"
    role="menu"
    aria-label="Code language"
    onPointerDown={event => event.stopPropagation()}
  >
    {CODE_LANGUAGES.map(item => (
      <button
        key={item.value}
        type="button"
        role="menuitemradio"
        aria-checked={language === item.value}
        onPointerDown={event => {
          event.preventDefault();
          onSelect(item.value);
        }}
      >
        {item.label}
      </button>
    ))}
  </div>
);
