import * as React from "react";
import type { ArrangeMode } from "../arrange";
import { useMenuClamp } from "./use-menu-clamp";

export type IArrangeOption = {
  mode: ArrangeMode;
  label: string;
};

export const ARRANGE_OPTIONS: IArrangeOption[] = [
  { mode: "left", label: "Align left" },
  { mode: "center", label: "Align horizontal centers" },
  { mode: "right", label: "Align right" },
  { mode: "top", label: "Align top" },
  { mode: "middle", label: "Align vertical centers" },
  { mode: "bottom", label: "Align bottom" },
  { mode: "distribute-x", label: "Distribute horizontally" },
  { mode: "distribute-y", label: "Distribute vertically" },
];

type IArrangeMenuProps = {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (mode: ArrangeMode) => void;
};

type IArrangeMenuPopoverProps = {
  onSelect: (mode: ArrangeMode) => void;
};

const ArrangeMenuPopover = ({ onSelect }: IArrangeMenuPopoverProps) => {
  const ref = React.useRef<HTMLDivElement>(null);
  useMenuClamp(ref);
  return (
    <div
      ref={ref}
      className="board-popover board-align-menu board-arrange-menu"
      role="menu"
      aria-label="Arrange selection"
      onPointerDown={event => event.stopPropagation()}
    >
      {ARRANGE_OPTIONS.map(option => (
        <button
          key={option.mode}
          type="button"
          role="menuitem"
          onPointerDown={event => {
            event.preventDefault();
            onSelect(option.mode);
          }}
        >
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
};

export const ArrangeMenu = ({
  open,
  onToggle,
  onClose,
  onSelect,
}: IArrangeMenuProps) => {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, onClose]);
  return (
    <div ref={ref} className="board-menu-group board-arrange-group">
      <button
        type="button"
        className="board-menu-trigger board-arrange-trigger"
        aria-label="Arrange selection"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Arrange"
        onPointerDown={event => {
          event.preventDefault();
          onToggle();
        }}
      >
        Arrange
        <span className="board-menu-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? <ArrangeMenuPopover onSelect={onSelect} /> : null}
    </div>
  );
};
