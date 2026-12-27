import * as React from "react";
import type {
  IProjectStyleGuide,
  IResourceKind,
  ISite,
  ISkill,
  IWorkspaceHome,
  IWorkspaceSchedule,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  CalendarClockIcon,
  FileTextIcon,
  GlobeIcon,
  HistoryIcon,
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
  | "activity"
  | "schedules"
  | "styleGuides"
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
};

export type ILibraryContext = {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  schedules: IWorkspaceSchedule[] | null;
  styleGuides?: IProjectStyleGuide[] | null;
  skills: ISkill[] | null;
  sites?: ISite[] | null;
};

export const LIBRARY_CATEGORIES: ILibraryCategory[] = [
  {
    key: "workspaces",
    label: "Workspaces",
    description: "Live environments for Breezy",
    icon: TerminalIcon,
  },
  {
    key: "teammates",
    label: "Teammates",
    description: "People with access here",
    icon: UsersIcon,
  },
  {
    key: "activity",
    label: "Activity",
    description: "Who changed what and when",
    icon: HistoryIcon,
  },
  {
    key: "schedules",
    label: "Schedules",
    description: "Reminders and recurring prompts",
    icon: CalendarClockIcon,
  },
  {
    key: "styleGuides",
    label: "Style guides",
    description: "Project DESIGN.md standards",
    icon: FileTextIcon,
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

export const LIBRARY_CATEGORY_FOR_RESOURCE_KIND: Record<
  IResourceKind,
  LibraryCategoryKey
> = {
  site: "sites",
  skill: "skills",
  connector: "connectors",
  jam_board: "boards",
  design: "designs",
  file: "files",
  mailbox: "mailboxes",
  vault: "secrets",
  secret: "secrets",
  computer: "other",
  sandbox: "workspaces",
  other: "other",
};

export const resourceChildren = (
  home: IWorkspaceHome,
  kinds: IResourceKind[],
) =>
  (home.resources ?? [])
    .filter(resource => kinds.includes(resource.kind))
    .map(resource => resource);

const countOf = (items: unknown[] | null | undefined) =>
  items ? items.length : 0;

const specialCounts = (context: ILibraryContext) => ({
  workspaces: context.home.sandboxes.length,
  teammates: countOf(context.team?.members),
  schedules: countOf(context.schedules),
  styleGuides: countOf(context.styleGuides),
  skills: countOf(context.skills),
  sites: countOf(context.sites),
});

export const categoryCount = (
  category: ILibraryCategory,
  context: ILibraryContext,
): number | null => {
  if (category.key === "activity") return null;
  const special = specialCounts(context);
  const key = category.key as keyof typeof special;
  if (key in special) return special[key] ?? 0;
  if (category.kinds) {
    return resourceChildren(context.home, category.kinds).length;
  }
  return 0;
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
  const count = categoryCount(category, context);
  return (
    <button type="button" className="shell-category-tile" onClick={onOpen}>
      <span className="shell-category-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="shell-category-head">
        <strong>{category.label}</strong>
        {count === null ? null : (
          <span className="shell-category-count">{count}</span>
        )}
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
