import * as React from "react";
import type { IResource, IWorkspaceHome } from "@uikit/shell-api/contracts";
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

function ResourceCard({ resource }: { resource: IResource }) {
  const Icon = RESOURCE_ICONS[resource.kind] ?? BoxIcon;
  return (
    <article className="shell-library-card">
      <span className="shell-library-glyph" aria-hidden="true">
        <Icon size={16} />
      </span>
      <strong>{resource.name}</strong>
      <span>{resource.kind.replaceAll("_", " ")}</span>
    </article>
  );
}

export function LibraryResourceCategoryView({
  category,
  home,
}: {
  category: ILibraryCategory;
  home: IWorkspaceHome;
}) {
  const resources = category.kinds
    ? resourceChildren(home, category.kinds)
    : [];
  if (resources.length === 0) {
    return (
      <p className="shell-library-empty">
        No {category.label.toLowerCase()} yet. Ask CoS in a thread to add one to
        this workspace.
      </p>
    );
  }
  return (
    <div className="shell-library-grid">
      {resources.map(resource => (
        <ResourceCard key={resource.id} resource={resource} />
      ))}
    </div>
  );
}
