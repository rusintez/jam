import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  ChevronDownIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  PaletteIcon,
  PresentationIcon,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ARTIFACT_ICONS: Record<IArtifactSummary["kind"], LucideIcon> = {
  site: FolderOpenIcon,
  deck: PresentationIcon,
  doc: FileTextIcon,
  design: PaletteIcon,
  board: LayoutDashboardIcon,
  file: FileIcon,
  other: BoxIcon,
};

function ArtifactMenuItems({
  artifacts,
  selectedId,
  onSelect,
}: {
  artifacts: readonly IArtifactSummary[];
  selectedId: string | null;
  onSelect: (artifactId: string) => void;
}) {
  return (
    <DropdownMenuRadioGroup
      value={selectedId ?? ""}
      onValueChange={value => {
        if (value && value !== selectedId) onSelect(value);
      }}
    >
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind];
        return (
          <DropdownMenuRadioItem
            key={artifact.id}
            value={artifact.id}
            aria-label={artifact.title}
            closeOnClick
          >
            <Icon size={14} aria-hidden="true" />
            <span className="shell-studio-artifact-option">
              {artifact.title}
            </span>
          </DropdownMenuRadioItem>
        );
      })}
    </DropdownMenuRadioGroup>
  );
}

export function StudioArtifactMenu({
  artifacts,
  selectedId,
  onSelect,
}: {
  artifacts: readonly IArtifactSummary[];
  selectedId: string | null;
  onSelect: (artifactId: string) => void;
}) {
  if (artifacts.length === 0) return null;
  const current = artifacts.find(item => item.id === selectedId) ?? null;
  const CurrentIcon = current ? ARTIFACT_ICONS[current.kind] : BoxIcon;
  const label = current?.title ?? "Select artifact";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="shell-studio-tool shell-studio-menu-trigger shell-studio-artifact-trigger"
            aria-label="Select artifact"
            title={label}
          >
            <CurrentIcon size={14} aria-hidden="true" />
            <span className="shell-studio-artifact-label">{label}</span>
            <ChevronDownIcon size={10} aria-hidden="true" />
          </button>
        }
      />
      <DropdownMenuContent
        className="shell-studio-artifact-menu-content"
        align="start"
        sideOffset={6}
      >
        <ArtifactMenuItems
          artifacts={artifacts}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
