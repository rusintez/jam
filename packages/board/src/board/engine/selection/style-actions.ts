import type { ColorId, FontSize, TextColorId } from "../../model";
import {
  alignSelection,
  colorSelection,
  fontSizeSelection,
  hiddenSelection,
  lockedSelection,
  showHiddenObjects,
} from "../object-style";
import type { IActionHelpers } from "./deps";

const setColor = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (color: ColorId | TextColorId) => {
    const doc = colorSelection(state(), color);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "style");
  };
};

const setTitle = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (title: string) => {
    const current = state();
    const next = title.trim();
    if (!next || next === current.doc.title) return;
    host.pushHistory();
    setDoc({ ...current.doc, title: next }, "title");
  };
};

const toggleTheme = (helpers: IActionHelpers) => {
  const { host, state } = helpers;
  return () => {
    const next = state().theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("uikit-board-theme", next);
    } catch {
      // Theme is a local preference; storage can be unavailable.
    }
    host.setValue("theme", next, "theme");
  };
};

const setAlign = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (align: "left" | "center" | "right") => {
    const doc = alignSelection(state(), align);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "style");
  };
};

const setFontSize = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (fontSize: FontSize) => {
    const doc = fontSizeSelection(state(), fontSize);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "style");
  };
};

const setLocked = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (locked: boolean) => {
    const doc = lockedSelection(state(), locked);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "lock");
  };
};

const setHidden = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setSelected } = helpers;
  return (hidden: boolean) => {
    const doc = hiddenSelection(state(), hidden);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "hide");
    if (hidden) setSelected([], "hide");
  };
};

const showHidden = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return () => {
    const doc = showHiddenObjects(state());
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "show-hidden");
  };
};

export const createStyleActions = (helpers: IActionHelpers) => ({
  setColor: setColor(helpers),
  setTitle: setTitle(helpers),
  toggleTheme: toggleTheme(helpers),
  setAlign: setAlign(helpers),
  setFontSize: setFontSize(helpers),
  setLocked: setLocked(helpers),
  setHidden: setHidden(helpers),
  showHidden: showHidden(helpers),
});
