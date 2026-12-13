import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { ArrangeMode } from "../arrange";
import { board } from "../board";
import type { ColorId, FontSize, TextAlign, TextColorId } from "../model";
import { toggleToolbarMenu, type ToolbarMenu } from "../toolbar-menu";
import { AlignMenu } from "./align-menu";
import { ArrangeMenu } from "./arrange-menu";
import { ColorMenu } from "./color-menu";
import { FontMenu } from "./font-menu";
import type { ISelectionMenuState } from "./selection-menu-state";
import type { SetToolbarMenu } from "./selection-types";

type BoardApi = TypesOf<typeof board>["api"];

type IStyleControlsProps = {
  menu: ISelectionMenuState;
  multi: boolean;
  api: BoardApi;
  activeMenu: ToolbarMenu;
  setActiveMenu: SetToolbarMenu;
};

type IStyleActions = {
  toggleAlign: () => void;
  selectAlign: (align: TextAlign) => void;
  toggleArrange: () => void;
  close: () => void;
  selectArrange: (mode: ArrangeMode) => void;
  toggleFont: () => void;
  selectFont: (size: FontSize) => void;
  toggleColor: () => void;
  selectColor: (color: ColorId | TextColorId) => void;
};

const useStyleActions = (
  api: BoardApi,
  setActiveMenu: SetToolbarMenu,
): IStyleActions => {
  const toggle = (menu: Exclude<ToolbarMenu, null>) => () =>
    setActiveMenu(current => toggleToolbarMenu(current, menu));
  const select =
    <T,>(apply: (value: T) => void) =>
    (value: T) => {
      apply(value);
      setActiveMenu(null);
    };
  return {
    toggleAlign: toggle("align"),
    selectAlign: select(api.setAlign),
    toggleArrange: toggle("arrange"),
    close: () => setActiveMenu(null),
    selectArrange: select(api.arrangeSelection),
    toggleFont: toggle("font"),
    selectFont: select(api.setFontSize),
    toggleColor: toggle("color"),
    selectColor: select(api.setColor),
  };
};

export const StyleControls = ({
  menu,
  multi,
  api,
  activeMenu,
  setActiveMenu,
}: IStyleControlsProps) => {
  const actions = useStyleActions(api, setActiveMenu);
  return (
    <>
      {menu.hasObjectStyle ? (
        <AlignMenu
          activeAlign={menu.activeAlign}
          open={activeMenu === "align"}
          onToggle={actions.toggleAlign}
          onSelect={actions.selectAlign}
        />
      ) : null}
      {multi ? (
        <ArrangeMenu
          open={activeMenu === "arrange"}
          onToggle={actions.toggleArrange}
          onClose={actions.close}
          onSelect={actions.selectArrange}
        />
      ) : null}
      {menu.sizeable ? (
        <FontMenu
          activeFont={menu.activeFont}
          open={activeMenu === "font"}
          onToggle={actions.toggleFont}
          onSelect={actions.selectFont}
        />
      ) : null}
      {menu.palette ? (
        <ColorMenu
          palette={menu.palette}
          activeColor={menu.activeColor}
          mixed={menu.colorMixed}
          spec={menu.colorSpec}
          label={menu.colorLabel}
          open={activeMenu === "color"}
          onToggle={actions.toggleColor}
          onSelect={actions.selectColor}
        />
      ) : null}
    </>
  );
};
