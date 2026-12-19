import * as React from "react";
import { CommandItem } from "@/components/ui/command";

export function PaletteItem({
  id,
  label,
  hint,
  keywords,
  icon,
  shortcut,
  selected,
  disabled,
  onSelect,
}: {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  selected?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={`${label} ${keywords ?? ""} ${id}`}
      disabled={disabled}
      onSelect={() => onSelect()}
    >
      {icon}
      <span className="shell-command-label">{label}</span>
      {selected || hint || shortcut ? (
        <span className="shell-command-meta">
          {selected ? "Current" : hint}
          {shortcut ? <kbd>{shortcut}</kbd> : null}
        </span>
      ) : null}
    </CommandItem>
  );
}
