import * as React from "react";
import { XIcon } from "lucide-react";

export function StudioHeader({
  children,
  onClose,
}: {
  children?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <header className="shell-studio-head">
      {children}
      <button
        type="button"
        className="shell-studio-tool shell-studio-close"
        onClick={onClose}
        aria-label="Close Studio"
        title="Close Studio"
      >
        <XIcon size={14} aria-hidden="true" />
      </button>
    </header>
  );
}
