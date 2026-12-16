import * as React from "react";
import type {
  IResourceKind,
  IWorkspaceHome,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  CalendarClockIcon,
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  PaletteIcon,
  PlugIcon,
  SparklesIcon,
  TerminalIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

export type LibraryCategoryKey =
  | "workspaces"
  | "teammates"
  | "schedules"
  | "skills"
  | "connectors"
  | "files"
  | "sites"
  | "designs"
  | "boards"
  | "mailboxes"
  | "secrets"
  | "other";

export type ILibraryCategory = {
  key: LibraryCategoryKey;
  label: string;
  description: string;
  icon: LucideIcon;
  kinds?: IResourceKind[];
  soon?: boolean;
};

export type ILibraryContext = {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
};

export const LIBRARY_CATEGORIES: ILibraryCategory[] = [
  {
    key: "workspaces",
    label: "Workspaces",
    description: "Live environments for Astra",
    icon: TerminalIcon,
  },
  {
    key: "teammates",
    label: "Teammates",
    description: "People with access here",
    icon: UsersIcon,
  },
  {
    key: "schedules",
    label: "Schedules",
    description: "Recurring agent runs",
    icon: CalendarClockIcon,
    soon: true,
  },
  {
    key: "skills",
    label: "Skills",
    description: "How agents should work",
    icon: SparklesIcon,
    kinds: ["skill"],
  },
  {
    key: "connectors",
    label: "Connectors",
    description: "External tools and data",
    icon: PlugIcon,
    kinds: ["connector"],
  },
  {
    key: "files",
    label: "Files",
    description: "Documents and uploads",
    icon: FileTextIcon,
    kinds: ["file"],
  },
  {
    key: "sites",
    label: "Sites",
    description: "Published web artifacts",
    icon: GlobeIcon,
    kinds: ["site"],
  },
  {
    key: "designs",
    label: "Designs",
    description: "Visual explorations",
    icon: PaletteIcon,
    kinds: ["design"],
  },
  {
    key: "boards",
    label: "Boards",
    description: "Collaborative Jam boards",
    icon: LayoutDashboardIcon,
    kinds: ["jam_board"],
  },
  {
    key: "mailboxes",
    label: "Mailboxes",
    description: "Shared email inboxes",
    icon: MailIcon,
    kinds: ["mailbox"],
  },
  {
    key: "secrets",
    label: "Vaults & secrets",
    description: "Credentials and vaults",
    icon: KeyRoundIcon,
    kinds: ["vault", "secret"],
  },
  {
    key: "other",
    label: "Other",
    description: "Displays and other resources",
    icon: BoxIcon,
    kinds: ["other", "computer"],
  },
];

export const resourceChildren = (
  home: IWorkspaceHome,
  kinds: IResourceKind[],
) =>
  (home.resources ?? [])
    .filter(resource => kinds.includes(resource.kind))
    .map(resource => resource);

export const categoryCount = (
  category: ILibraryCategory,
  context: ILibraryContext,
) => {
  if (category.key === "workspaces") return context.home.sandboxes.length;
  if (category.key === "teammates") return context.team?.members.length ?? 0;
  if (category.key === "schedules") return 0;
  return resourceChildren(context.home, category.kinds ?? []).length;
};

function CategoryTile({
  category,
  context,
  onOpen,
}: {
  category: ILibraryCategory;
  context: ILibraryContext;
  onOpen: () => void;
}) {
  const Icon = category.icon;
  return (
    <button type="button" className="shell-category-tile" onClick={onOpen}>
      <span className="shell-category-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="shell-category-head">
        <strong>{category.label}</strong>
        <span className="shell-category-count">
          {category.soon ? "Soon" : categoryCount(category, context)}
        </span>
      </span>
      <span className="shell-category-desc">{category.description}</span>
    </button>
  );
}

export function LibraryCategoryGrid({
  context,
  onOpen,
}: {
  context: ILibraryContext;
  onOpen: (key: LibraryCategoryKey) => void;
}) {
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>All resources</h2>
        <span>{LIBRARY_CATEGORIES.length}</span>
      </div>
      <div className="shell-category-grid">
        {LIBRARY_CATEGORIES.map(category => (
          <CategoryTile
            key={category.key}
            category={category}
            context={context}
            onOpen={() => onOpen(category.key)}
          />
        ))}
      </div>
    </section>
  );
}

export function LibraryCategoryHeader({
  title,
  count,
  onBack,
}: {
  title: string;
  count?: number;
  onBack: () => void;
}) {
  return (
    <div className="shell-library-category-head">
      <button type="button" className="shell-library-back" onClick={onBack}>
        ← Library
      </button>
      <div>
        <h1>{title}</h1>
        {count !== undefined ? <span>{count}</span> : null}
      </div>
    </div>
  );
}
