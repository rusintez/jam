import * as React from "react";
import { CommandGroup } from "@/components/ui/command";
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
import { PaletteItem } from "./PaletteItem";
import type { IPaletteProps } from "./types";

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

export function WorkspacesGroup(props: IPaletteProps) {
  const { state, capabilities } = props;
  const home = state.home;
  if (!home || !capabilities.library) return null;
  return (
    <CommandGroup heading="Workspaces">
      <PaletteItem
        id="workspace-new"
        label="New workspace"
        keywords="create sandbox environment"
        icon={<TerminalIcon size={15} />}
        onSelect={() =>
          props.run(() =>
            props.openLibrary({ category: "workspaces", new: "1" }),
          )
        }
      />
      {home.sandboxes.map(sandbox => (
        <PaletteItem
          key={sandbox.id}
          id={`workspace-${sandbox.id}`}
          label={`Open workspace: ${sandbox.name}`}
          hint={`${sandboxStatusLabel(sandbox.status)}${sandbox.isDefault ? " · Default" : ""}`}
          keywords={`${sandbox.name} sandbox environment workspace`}
          icon={<TerminalIcon size={15} />}
          onSelect={() =>
            props.run(() =>
              props.openLibrary({
                category: "workspaces",
                workspace: sandbox.id,
              }),
            )
          }
        />
      ))}
    </CommandGroup>
  );
}

export function AssetsGroup(props: IPaletteProps) {
  const { artifacts, canLoadAssets, api } = props;
  if (!canLoadAssets && artifacts === null) return null;
  if (artifacts === null) {
    return (
      <CommandGroup heading="Assets">
        <PaletteItem
          id="assets-loading"
          label="Loading assets…"
          disabled
          onSelect={() => undefined}
        />
      </CommandGroup>
    );
  }
  if (artifacts.length === 0) return null;
  return (
    <CommandGroup heading="Assets">
      {artifacts.map(artifact => {
        const Icon = ARTIFACT_ICONS[artifact.kind] ?? FileTextIcon;
        return (
          <PaletteItem
            key={artifact.id}
            id={`asset-${artifact.id}`}
            label={`Open asset: ${artifact.title}`}
            hint={artifact.threadTitle}
            keywords={`${artifact.title} ${artifact.kind} ${artifact.threadTitle} ${artifact.creatorName}`}
            icon={<Icon size={15} />}
            onSelect={() =>
              props.run(() => api.openArtifact(artifact.threadId, artifact.id))
            }
          />
        );
      })}
    </CommandGroup>
  );
}

export function LibraryGroup(props: IPaletteProps) {
  const { capabilities } = props;
  const home = props.state.home;
  if (!capabilities.library || !home) return null;
  const resources = home.resources ?? [];
  return (
    <CommandGroup heading="Library">
      {LIBRARY_CATEGORIES.map(category => {
        const Icon = category.icon;
        return (
          <PaletteItem
            key={category.key}
            id={`library-${category.key}`}
            label={`Open library: ${category.label}`}
            hint={category.description}
            keywords={`${category.label} ${category.description}`}
            icon={<Icon size={15} />}
            onSelect={() =>
              props.run(() => props.openLibrary({ category: category.key }))
            }
          />
        );
      })}
      {resources.map(resource => {
        const category = LIBRARY_CATEGORIES.find(item =>
          item.kinds?.includes(resource.kind),
        );
        const Icon = RESOURCE_ICONS[resource.kind] ?? BoxIcon;
        const params: Record<string, string> = {};
        if (category) params.category = category.key as LibraryCategoryKey;
        params.resource = resource.id;
        return (
          <PaletteItem
            key={resource.id}
            id={`resource-${resource.id}`}
            label={`Open resource: ${resource.name}`}
            hint={resource.kind.replaceAll("_", " ")}
            keywords={`${resource.name} ${resource.kind} resource`}
            icon={<Icon size={15} />}
            onSelect={() => props.run(() => props.openLibrary(params))}
          />
        );
      })}
    </CommandGroup>
  );
}
