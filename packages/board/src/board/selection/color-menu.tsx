import * as React from "react";
import {
  COLORS,
  SHAPE_SOLID_COLOR_IDS,
  SHAPE_TINT_COLOR_IDS,
  STICKER_COLOR_IDS,
  TEXT_COLORS,
  TEXT_COLOR_IDS,
  isShapeColor,
  isTextColor,
  type ColorId,
  type ColorPalette,
  type TextColorId,
} from "../model";
import { clampColorMenuToViewport } from "./menu-clamp";
import type { IActiveColorSpec } from "./selection-menu-state";

type ColorChoice = ColorId | TextColorId;

type IColorChoicesProps = {
  ids: readonly ColorChoice[];
  activeColor: ColorChoice | null;
  onPick: (color: ColorChoice) => void;
};

const ColorChoices = ({ ids, activeColor, onPick }: IColorChoicesProps) => (
  <div className="board-color-row">
    {ids.map(color => {
      const textColor = isTextColor(color);
      const label = textColor ? TEXT_COLORS[color].label : COLORS[color].label;
      const background = textColor
        ? TEXT_COLORS[color].ink
        : COLORS[color].fill;
      const border =
        !textColor && isShapeColor(color) ? COLORS[color].border : undefined;
      return (
        <button
          key={color}
          type="button"
          className="board-color-choice"
          role="menuitemradio"
          aria-checked={activeColor === color}
          aria-label={`Set color ${label}`}
          title={label}
          onPointerDown={event => {
            event.preventDefault();
            onPick(color);
          }}
        >
          <span
            className="board-color-dot"
            style={{ background, borderColor: border }}
          />
        </button>
      );
    })}
  </div>
);

type IColorMenuProps = {
  palette: ColorPalette;
  activeColor: ColorChoice | null;
  mixed: boolean;
  spec: IActiveColorSpec | null;
  label: string;
  open: boolean;
  onToggle: () => void;
  onSelect: (color: ColorChoice) => void;
};

type IColorMenuPopoverProps = {
  palette: ColorPalette;
  activeColor: ColorChoice | null;
  label: string;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onSelect: (color: ColorChoice) => void;
};

const ColorMenuPopover = ({
  palette,
  activeColor,
  label,
  menuRef,
  onSelect,
}: IColorMenuPopoverProps) => (
  <div
    ref={menuRef}
    className="board-popover board-color-menu"
    role="menu"
    aria-label={label}
    onPointerDown={event => event.stopPropagation()}
  >
    {palette === "shape" ? (
      <>
        <ColorChoices
          ids={SHAPE_SOLID_COLOR_IDS}
          activeColor={activeColor}
          onPick={onSelect}
        />
        <ColorChoices
          ids={SHAPE_TINT_COLOR_IDS}
          activeColor={activeColor}
          onPick={onSelect}
        />
      </>
    ) : (
      <ColorChoices
        ids={palette === "text" ? TEXT_COLOR_IDS : STICKER_COLOR_IDS}
        activeColor={activeColor}
        onPick={onSelect}
      />
    )}
  </div>
);

type IColorMenuTriggerProps = {
  label: string;
  mixed: boolean;
  spec: IActiveColorSpec | null;
  open: boolean;
  onToggle: () => void;
};

const ColorMenuTrigger = ({
  label,
  mixed,
  spec,
  open,
  onToggle,
}: IColorMenuTriggerProps) => (
  <button
    type="button"
    className="board-menu-trigger board-color-trigger"
    aria-label={label}
    aria-haspopup="menu"
    aria-expanded={open}
    title={label}
    data-mixed={mixed ? "" : undefined}
    onPointerDown={event => {
      event.preventDefault();
      onToggle();
    }}
  >
    <span
      className="board-color-dot"
      style={
        spec ? { background: spec.fill, borderColor: spec.border } : undefined
      }
    />
    <span className="board-menu-caret" aria-hidden="true">
      ▾
    </span>
  </button>
);

export const ColorMenu = ({
  palette,
  activeColor,
  mixed,
  spec,
  label,
  open,
  onToggle,
  onSelect,
}: IColorMenuProps) => {
  const menuRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (!menu) return;
    const clamp = () => clampColorMenuToViewport(menu);
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [open]);
  return (
    <>
      <span className="board-sel-divider" />
      <div className="board-menu-group">
        <ColorMenuTrigger
          label={label}
          mixed={mixed}
          spec={spec}
          open={open}
          onToggle={onToggle}
        />
        {open ? (
          <ColorMenuPopover
            palette={palette}
            activeColor={activeColor}
            label={label}
            menuRef={menuRef}
            onSelect={onSelect}
          />
        ) : null}
      </div>
      <span className="board-sel-divider" />
    </>
  );
};
