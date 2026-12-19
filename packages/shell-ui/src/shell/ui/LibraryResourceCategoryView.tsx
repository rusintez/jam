import * as React from "react";
import type {
  IResource,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../transport/types";
import { ResourceDialog } from "./ResourceDialog";
import {
  BoxIcon,
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  MonitorIcon,
  PaletteIcon,
  PlugIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import type { ILibraryCategory } from "./LibraryCategories";
import { resourceChildren } from "./LibraryCategories";

const RESOURCE_ICONS: Record<string, LucideIcon> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  computer: MonitorIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: KeyRoundIcon,
  secret: KeyRoundIcon,
  skill: SparklesIcon,
  other: BoxIcon,
};

function ResourceCard({
  resource,
  onOpen,
}: {
  resource: IResource;
  onOpen: () => void;
}) {
  const Icon = RESOURCE_ICONS[resource.kind] ?? BoxIcon;
  return (
    <button
      type="button"
      className="shell-library-card shell-library-card-button"
      onClick={onOpen}
    >
      <span className="shell-library-glyph" aria-hidden="true">
        <Icon size={16} />
      </span>
      <strong>{resource.name}</strong>
      <span>{resource.kind.replaceAll("_", " ")}</span>
    </button>
  );
}

type ILibraryResourceCategoryViewProps = {
  category: ILibraryCategory;
  home: IWorkspaceHome;
  transport: IShellTransport;
  initialSelectedId?: string | null;
  onEvent: (event: IWorkspaceEvent) => void;
};

export function LibraryResourceCategoryView({
  category,
  home,
  transport,
  initialSelectedId,
  onEvent,
}: ILibraryResourceCategoryViewProps) {
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialSelectedId ?? null,
  );
  const resources = category.kinds
    ? resourceChildren(home, category.kinds)
    : [];
  const selected = resources.find(resource => resource.id === selectedId);
  if (resources.length === 0) {
    return (
      <p className="shell-library-empty">
        No {category.label.toLowerCase()} yet. Ask CoS in a thread to add one to
        this account.
      </p>
    );
  }
  return (
    <>
      <div className="shell-library-grid">
        {resources.map(resource => (
          <ResourceCard
            key={resource.id}
            resource={resource}
            onOpen={() => setSelectedId(resource.id)}
          />
        ))}
      </div>
      {selected ? (
        <ResourceDialog
          key={selected.id}
          resource={selected}
          workspaceId={home.workspace.id}
          threads={home.threads}
          transport={transport}
          onEvent={onEvent}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </>
  );
}
