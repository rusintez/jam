import * as React from "react";

type Focusable = HTMLButtonElement | HTMLInputElement | HTMLElement;
const selector =
  'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusables = (node: HTMLElement) => [
  ...node.querySelectorAll<Focusable>(selector),
];

function useInitialFocus(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (ref.current) focusables(ref.current)[0]?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [ref]);
}

function useFocusTrap(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !ref.current) return;
      const items = focusables(ref.current);
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [ref]);
}

export function useShareFocus(
  ref: React.RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  useInitialFocus(ref);
  useFocusTrap(ref);
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}
