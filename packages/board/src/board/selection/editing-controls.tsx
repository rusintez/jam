import * as React from "react";
import { CodeControls } from "./code-controls";
import { FormattingControls } from "./formatting-controls";
import { LinkControl } from "./link-control";
import type { ICodeSelection } from "./use-code-selection";

type IEditingControlsProps = {
  linkOpen: boolean;
  onLinkOpen: () => void;
  onLinkClose: () => void;
  codeMenuOpen: boolean;
  onToggleCodeMenu: () => void;
  code: ICodeSelection;
};

export const EditingControls = ({
  linkOpen,
  onLinkOpen,
  onLinkClose,
  codeMenuOpen,
  onToggleCodeMenu,
  code,
}: IEditingControlsProps) => (
  <>
    <FormattingControls />
    <span className="board-sel-divider" />
    <LinkControl open={linkOpen} onOpen={onLinkOpen} onClose={onLinkClose} />
    <CodeControls
      inCode={code.inCode}
      language={code.language}
      menuOpen={codeMenuOpen}
      onInsert={code.insertCode}
      onToggleMenu={onToggleCodeMenu}
    />
    <span className="board-sel-divider" />
  </>
);
