export type IDesignSystemPreset = {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
};

export type IDesignSystemGroup = {
  category: string;
  items: IDesignSystemPreset[];
};

export const filterDesignPresets = (
  presets: readonly IDesignSystemPreset[],
  query: string,
): IDesignSystemPreset[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...presets];
  return presets.filter(preset =>
    `${preset.title} ${preset.category} ${preset.summary} ${preset.id}`
      .toLowerCase()
      .includes(needle),
  );
};

export const groupDesignPresets = (
  presets: readonly IDesignSystemPreset[],
): IDesignSystemGroup[] => {
  const groups = new Map<string, IDesignSystemPreset[]>();
  for (const preset of presets) {
    const items = groups.get(preset.category) ?? [];
    items.push(preset);
    groups.set(preset.category, items);
  }
  return [...groups.entries()]
    .map(([category, items]) => ({
      category,
      items: items.toSorted((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
      ),
    }))
    .toSorted((a, b) =>
      a.category.localeCompare(b.category, undefined, {
        sensitivity: "base",
      }),
    );
};
