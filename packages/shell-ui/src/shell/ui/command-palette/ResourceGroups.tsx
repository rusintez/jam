import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  FileIcon,
  FileTextIcon,
  FolderOpenIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  MailIcon,
  PaletteIcon,
  PlugIcon,
  PresentationIcon,
  SparklesIcon,
  TerminalIcon,
} from "lucide-react";
import { sandboxStatusLabel } from "../../engine/sandboxes";
import {
  LIBRARY_CATEGORIES,
  type LibraryCategoryKey,
} from "../LibraryCategories";
import type { IPaletteEntry, IPaletteProps } from "./types";

const ARTIFACT_ICONS: Record<
  IArtifactSummary["kind"],
  React.ComponentType<{ size?: number }>
> = {
  site: FolderOpenIcon,
  deck: PresentationIcon,
  doc: FileTextIcon,
  design: PaletteIcon,
  board: LayoutDashboardIcon,
  file: FileIcon,
  other: BoxIcon,
};

const RESOURCE_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  computer: TerminalIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: SparklesIcon,
  secret: SparklesIcon,
  skill: SparklesIcon,
  other: BoxIcon,
};

const workspaceEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, capabilities } = props;
  const home = state.home;
  if (!home || !capabilities.library) return [];
  return [
    {
      id: "workspace-new",
      group: "Workspaces",
      label: "New workspace",
      keywords: "create sandbox environment",
      icon: <TerminalIcon size={15} />,
      onSelect: () =>
        props.run(() =>
          props.openLibrary({ category: "workspaces", new: "1" }),
        ),
    },
    ...home.sandboxes.map(sandbox => ({
      id: `workspace-${sandbox.id}`,
      group: "Workspaces",
      label: `Open workspace: ${sandbox.name}`,
      title: sandbox.name,
      hint: `${sandboxStatusLabel(sandbox.status)}${sandbox.isDefault ? " · Default" : ""}`,
      keywords: "sandbox environment workspace",
      icon: <TerminalIcon size={15} />,
      onSelect: () =>
        props.run(() =>
          props.openLibrary({
            category: "workspaces",
            workspace: sandbox.id,
          }),
        ),
    })),
  ];
};

const assetEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { artifacts, canLoadAssets } = props;
  if (!canLoadAssets && artifacts === null) return [];
  if (artifacts === null) {
    return [
      {
        id: "assets-loading",
        group: "Assets",
        label: "Loading assets…",
        disabled: true,
        onSelect: () => undefined,
      },
    ];
  }
  return artifacts.map(artifact => {
    const Icon = ARTIFACT_ICONS[artifact.kind] ?? FileTextIcon;
    return {
      id: `asset-${artifact.id}`,
      group: "Assets",
      label: `Open asset: ${artifact.title}`,
      title: artifact.title,
      hint: artifact.threadTitle,
      keywords: `${artifact.kind} ${artifact.threadTitle} ${artifact.creatorName} asset`,
      icon: <Icon size={15} />,
      onSelect: () =>
        props.run(() => props.api.openArtifact(artifact.threadId, artifact.id)),
    };
  });
};

const libraryEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { capabilities } = props;
  const home = props.state.home;
  if (!capabilities.library || !home) return [];
  const resources = home.resources ?? [];
  const entries: IPaletteEntry[] = LIBRARY_CATEGORIES.map(category => {
    const Icon = category.icon;
    return {
      id: `library-${category.key}`,
      group: "Library",
      label: `Open library: ${category.label}`,
      title: category.label,
      hint: category.description,
      keywords: `${category.description} library`,
      icon: <Icon size={15} />,
      onSelect: () =>
        props.run(() => props.openLibrary({ category: category.key })),
    };
  });
  for (const resource of resources) {
    const category = LIBRARY_CATEGORIES.find(item =>
      item.kinds?.includes(resource.kind),
    );
    const Icon = RESOURCE_ICONS[resource.kind] ?? BoxIcon;
    const params: Record<string, string> = {};
    if (category) params.category = category.key as LibraryCategoryKey;
    params.resource = resource.id;
    entries.push({
      id: `resource-${resource.id}`,
      group: "Library",
      label: `Open resource: ${resource.name}`,
      title: resource.name,
      hint: resource.kind.replaceAll("_", " "),
      keywords: `${resource.kind} resource`,
      icon: <Icon size={15} />,
      onSelect: () => props.run(() => props.openLibrary(params)),
    });
  }
  return entries;
};

export const resourceEntries = (props: IPaletteProps): IPaletteEntry[] => [
  ...workspaceEntries(props),
  ...assetEntries(props),
  ...libraryEntries(props),
];
