export const BOTTOM_TOOL_IDS = [
  "select",
  "hand",
  "sticky",
  "shape",
  "text",
  "section",
  "images",
  "icons",
  "comment",
] as const;

export type BottomToolId = (typeof BOTTOM_TOOL_IDS)[number];

const PRIORITY: readonly BottomToolId[] = [
  "select",
  "sticky",
  "shape",
  "comment",
  "text",
  "hand",
  "section",
  "images",
  "icons",
];

const COMPACT_BREAKPOINT = 640;
const TOOL_COST = 38;
const COMPACT_ZOOM_COST = 132;
const CHROME_COST = 28;

export type IBottomBarLayout = {
  compact: boolean;
  visibleTools: BottomToolId[];
  overflowTools: BottomToolId[];
};

const pickVisibleTools = (
  available: readonly BottomToolId[],
  budget: number,
) => {
  let used = 0;
  const visible = new Set<BottomToolId>();
  for (const id of PRIORITY) {
    if (!available.includes(id)) continue;
    if (used + TOOL_COST > budget) break;
    visible.add(id);
    used += TOOL_COST;
  }
  return available.filter(id => visible.has(id));
};

export const bottomBarLayout = (
  viewportWidth: number,
  canComment: boolean,
  readOnly = false,
  hasActions = false,
): IBottomBarLayout => {
  const available = readOnly
    ? canComment
      ? ["comment" as const]
      : []
    : BOTTOM_TOOL_IDS.filter(id => id !== "comment" || canComment);
  if (viewportWidth > COMPACT_BREAKPOINT) {
    return { compact: false, visibleTools: [...available], overflowTools: [] };
  }
  const budget = Math.max(
    0,
    viewportWidth - COMPACT_ZOOM_COST - CHROME_COST - (hasActions ? 40 : 0),
  );
  const visibleTools = pickVisibleTools(available, budget);
  const visible = new Set(visibleTools);
  return {
    compact: true,
    visibleTools,
    overflowTools: available.filter(id => !visible.has(id)),
  };
};
