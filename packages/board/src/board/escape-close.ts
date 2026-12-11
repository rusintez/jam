import * as React from "react";

type IEscapeCloseOptions = {
  enabled?: boolean;
  ignoreEditable?: boolean;
};

export function useEscapeClose(
  onClose: () => void,
  options: IEscapeCloseOptions = {},
) {
  const { enabled = true, ignoreEditable = false } = options;
  React.useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = event.target;
      if (
        ignoreEditable &&
        target instanceof HTMLElement &&
        target.closest("input, textarea, [contenteditable]")
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, ignoreEditable, onClose]);
}
