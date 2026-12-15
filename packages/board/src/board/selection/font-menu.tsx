import * as React from "react";
import { FONT_SIZES, FONT_SIZE_OPTIONS, type FontSize } from "../model";
import { useMenuClamp } from "./use-menu-clamp";

type IFontMenuProps = {
  activeFont: FontSize | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (size: FontSize) => void;
};

type IFontMenuPopoverProps = {
  activeFont: FontSize | null;
  onSelect: (size: FontSize) => void;
};

const FontMenuPopover = ({ activeFont, onSelect }: IFontMenuPopoverProps) => {
  const ref = React.useRef<HTMLDivElement>(null);
  useMenuClamp(ref);
  return (
    <div
      ref={ref}
      className="board-font-menu"
      role="menu"
      aria-label="Font size"
      onPointerDown={event => event.stopPropagation()}
    >
      {FONT_SIZE_OPTIONS.map(size => (
        <button
          key={size}
          type="button"
          role="menuitemradio"
          aria-checked={activeFont === size}
          onPointerDown={event => {
            event.preventDefault();
            onSelect(size);
          }}
        >
          <span
            className="board-font-menu-label"
            style={{ fontSize: FONT_SIZES[size].px }}
          >
            {FONT_SIZES[size].label}
          </span>
        </button>
      ))}
    </div>
  );
};

export const FontMenu = ({
  activeFont,
  open,
  onToggle,
  onSelect,
}: IFontMenuProps) => (
  <div className="board-font-group">
    <button
      type="button"
      className="board-font-size"
      aria-label="Font size"
      aria-haspopup="menu"
      aria-expanded={open}
      title="Font size"
      onPointerDown={event => {
        event.preventDefault();
        onToggle();
      }}
    >
      {activeFont ? FONT_SIZES[activeFont].label : "Mixed"}
      <span aria-hidden="true">▾</span>
    </button>
    {open ? (
      <FontMenuPopover activeFont={activeFont} onSelect={onSelect} />
    ) : null}
  </div>
);
