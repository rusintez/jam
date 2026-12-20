import type { ComponentType } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

export type ILucideIconOption = {
  id: string;
  label: string;
  icon: LucideIcon;
};

export const lucideIconId = (name: string): string =>
  name
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();

export const lucideIconLabel = (id: string): string =>
  id
    .split("-")
    .map(part =>
      part ? `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}` : part,
    )
    .join(" ");

let catalogPromise: Promise<readonly ILucideIconOption[]> | null = null;
let iconMapPromise: Promise<ReadonlyMap<string, LucideIcon>> | null = null;

const buildCatalog = (
  icons: Record<string, ComponentType<LucideProps>>,
): readonly ILucideIconOption[] =>
  Object.entries(icons)
    .map(([name, icon]) => {
      const id = lucideIconId(name);
      return { id, label: lucideIconLabel(id), icon: icon as LucideIcon };
    })
    .toSorted((left, right) => left.label.localeCompare(right.label));

export const loadLucideCatalog = (): Promise<readonly ILucideIconOption[]> => {
  if (!catalogPromise) {
    catalogPromise = import("lucide-react").then(module => {
      const icons = module.icons as unknown as Record<
        string,
        ComponentType<LucideProps>
      >;
      return buildCatalog(icons);
    });
  }
  return catalogPromise;
};

const loadIconMap = (): Promise<ReadonlyMap<string, LucideIcon>> => {
  if (!iconMapPromise) {
    iconMapPromise = loadLucideCatalog().then(
      entries => new Map(entries.map(entry => [entry.id, entry.icon])),
    );
  }
  return iconMapPromise;
};

export const loadLucideIcon = async (id: string): Promise<LucideIcon | null> =>
  (await loadIconMap()).get(id) ?? null;
