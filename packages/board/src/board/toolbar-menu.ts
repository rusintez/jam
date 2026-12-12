export const TOOLBAR_MENUS = [
  "code",
  "font",
  "align",
  "arrange",
  "color",
  "link",
] as const;

export type ToolbarMenu = (typeof TOOLBAR_MENUS)[number] | null;

export const toggleToolbarMenu = (
  current: ToolbarMenu,
  next: Exclude<ToolbarMenu, null>,
): ToolbarMenu => (current === next ? null : next);
