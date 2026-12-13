import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { currentCodeElement, languageFromClass } from "../code";
import {
  applyCodeLanguageToCurrent,
  insertCodeBlock,
  notifyCodeEditor,
} from "./code-block";
import type { SetToolbarMenu } from "./selection-types";

type BoardApi = TypesOf<typeof board>["api"];

export type ICodeSelection = {
  inCode: boolean;
  language: string;
  insertCode: () => void;
  chooseLanguage: (language: string) => void;
};

export const useCodeSelection = (
  editing: string | null,
  api: BoardApi,
  resetMenu: SetToolbarMenu,
): ICodeSelection => {
  const [inCode, setInCode] = React.useState(false);
  const [language, setLanguage] = React.useState("auto");

  React.useEffect(() => {
    const update = () => {
      const code = editing ? currentCodeElement() : null;
      setInCode(Boolean(code));
      if (!code) {
        resetMenu(null);
        return;
      }
      setLanguage(languageFromClass(code.className) ?? "auto");
    };
    document.addEventListener("selectionchange", update);
    update();
    return () => document.removeEventListener("selectionchange", update);
  }, [editing, resetMenu]);

  const insertCode = () => {
    const inserted = insertCodeBlock();
    if (!inserted) return;
    if (editing) api.setCodeBlockMode(editing);
    notifyCodeEditor(inserted.editor);
  };

  const chooseLanguage = (next: string) => {
    if (!applyCodeLanguageToCurrent(next)) return;
    setLanguage(next);
    resetMenu(null);
  };

  return { inCode, language, insertCode, chooseLanguage };
};
