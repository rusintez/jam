import * as React from "react";
import {
  applyLinkToSelection,
  focusEditorAtRange,
  selectedAnchor,
  unlinkAnchor,
} from "./link-selection";

export const useLinkEditor = (
  open: boolean,
  onOpen: () => void,
  onClose: () => void,
) => {
  const [value, setValue] = React.useState("https://");
  const [error, setError] = React.useState("");
  const rangeRef = React.useRef<Range | null>(null);

  const toggle = () => {
    if (open) {
      onClose();
      return;
    }
    const anchor = selectedAnchor();
    const selection = window.getSelection();
    if (!selection) return;
    if (anchor) {
      unlinkAnchor(anchor, selection);
      return;
    }
    if (!selection.rangeCount || selection.isCollapsed) return;
    rangeRef.current = selection.getRangeAt(0).cloneRange();
    setValue("https://");
    setError("");
    onOpen();
  };

  const apply = () => {
    const nextError = applyLinkToSelection(value, rangeRef.current);
    if (nextError) {
      setError(nextError);
      return;
    }
    onClose();
    setError("");
  };

  const cancel = () => {
    onClose();
    setError("");
    focusEditorAtRange(rangeRef.current);
  };

  return { value, setValue, error, setError, toggle, apply, cancel };
};
