import * as React from "react";
import { Icon } from "../icons/icons";
import type { TextAlign } from "../model";
import { useMenuClamp } from "./use-menu-clamp";

export type IAlignOption = {
  value: TextAlign;
  label: string;
  icon: React.ReactNode;
};

export const ALIGN_OPTIONS: IAlignOption[] = [
  {
    value: "left",
    label: "Align left",
    icon: (
      <Icon>
        <path d="M2.5 4h13M2.5 7.3h8M2.5 10.6h13M2.5 13.9h8" />
      </Icon>
    ),
  },
  {
    value: "center",
    label: "Align center",
    icon: (
      <Icon>
        <path d="M2.5 4h13M5 7.3h8M2.5 10.6h13M5 13.9h8" />
      </Icon>
    ),
  },
  {
    value: "right",
    label: "Align right",
    icon: (
      <Icon>
        <path d="M2.5 4h13M7.5 7.3h8M2.5 10.6h13M7.5 13.9h8" />
      </Icon>
    ),
  },
];

type IAlignMenuProps = {
  activeAlign: TextAlign | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (align: TextAlign) => void;
};

type IAlignMenuPopoverProps = {
  activeAlign: TextAlign | null;
  onSelect: (align: TextAlign) => void;
};

const AlignMenuPopover = ({
  activeAlign,
  onSelect,
}: IAlignMenuPopoverProps) => {
  const ref = React.useRef<HTMLDivElement>(null);
  useMenuClamp(ref);
  return (
    <div
      ref={ref}
      className="board-popover board-align-menu"
      role="menu"
      aria-label="Text alignment"
      onPointerDown={event => event.stopPropagation()}
    >
      {ALIGN_OPTIONS.map(option => (
        <button
          key={option.value}
          type="button"
          role="menuitemradio"
          aria-checked={activeAlign === option.value}
          onPointerDown={event => {
            event.preventDefault();
            onSelect(option.value);
          }}
        >
          {option.icon}
          <span>{option.label.replace("Align ", "")}</span>
        </button>
      ))}
    </div>
  );
};

export const AlignMenu = ({
  activeAlign,
  open,
  onToggle,
  onSelect,
}: IAlignMenuProps) => {
  const active =
    ALIGN_OPTIONS.find(option => option.value === activeAlign) ??
    ALIGN_OPTIONS[0];
  return (
    <div className="board-menu-group">
      <button
        type="button"
        className="board-menu-trigger board-align-trigger"
        aria-label="Text alignment"
        aria-haspopup="menu"
        aria-expanded={open}
        title={active.label}
        data-mixed={activeAlign ? undefined : ""}
        onPointerDown={event => {
          event.preventDefault();
          onToggle();
        }}
      >
        {active.icon}
        <span className="board-menu-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <AlignMenuPopover activeAlign={activeAlign} onSelect={onSelect} />
      ) : null}
    </div>
  );
};
