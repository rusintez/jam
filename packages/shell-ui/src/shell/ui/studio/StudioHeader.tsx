import * as React from "react";
import { XIcon } from "lucide-react";

export function StudioCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="shell-studio-tool shell-studio-close"
      onClick={onClose}
      aria-label="Close Studio"
      title="Close Studio"
    >
      <XIcon size={14} aria-hidden="true" />
    </button>
  );
}

export function StudioHeader({ children }: { children?: React.ReactNode }) {
  return <header className="shell-studio-head">{children}</header>;
}
