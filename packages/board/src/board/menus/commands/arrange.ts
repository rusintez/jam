import { cmd, type BoardApi } from "./types";

export const alignHorizontalCommands = (api: BoardApi) => [
  cmd(
    "arrange-align-left",
    "Align left",
    "Arrange",
    () => api.arrangeSelection("left"),
    { keywords: "align left arrange" },
  ),
  cmd(
    "arrange-align-center",
    "Align horizontal centers",
    "Arrange",
    () => api.arrangeSelection("center"),
    { keywords: "align center middle arrange" },
  ),
  cmd(
    "arrange-align-right",
    "Align right",
    "Arrange",
    () => api.arrangeSelection("right"),
    { keywords: "align right arrange" },
  ),
];

export const alignVerticalCommands = (api: BoardApi) => [
  cmd(
    "arrange-align-top",
    "Align top",
    "Arrange",
    () => api.arrangeSelection("top"),
    { keywords: "align top arrange" },
  ),
  cmd(
    "arrange-align-middle",
    "Align vertical centers",
    "Arrange",
    () => api.arrangeSelection("middle"),
    { keywords: "align middle center arrange" },
  ),
  cmd(
    "arrange-align-bottom",
    "Align bottom",
    "Arrange",
    () => api.arrangeSelection("bottom"),
    { keywords: "align bottom arrange" },
  ),
  cmd(
    "arrange-distribute-x",
    "Distribute horizontally",
    "Arrange",
    () => api.arrangeSelection("distribute-x"),
    { keywords: "distribute spacing horizontal arrange" },
  ),
  cmd(
    "arrange-distribute-y",
    "Distribute vertically",
    "Arrange",
    () => api.arrangeSelection("distribute-y"),
    { keywords: "distribute spacing vertical arrange" },
  ),
];

export const alignCommands = (api: BoardApi) => [
  ...alignHorizontalCommands(api),
  ...alignVerticalCommands(api),
];

export const reorderCommands = (api: BoardApi) => [
  cmd(
    "arrange-forward",
    "Bring forward",
    "Arrange",
    () => api.reorderSelection("forward"),
    { keywords: "order layer front z" },
  ),
  cmd(
    "arrange-front",
    "Bring to front",
    "Arrange",
    () => api.reorderSelection("front"),
    { keywords: "order layer top z" },
  ),
  cmd(
    "arrange-backward",
    "Bring backward",
    "Arrange",
    () => api.reorderSelection("backward"),
    { keywords: "order layer back z" },
  ),
  cmd(
    "arrange-back",
    "Bring to back",
    "Arrange",
    () => api.reorderSelection("back"),
    { keywords: "order layer bottom z" },
  ),
  cmd("group", "Group selection", "Arrange", () => api.groupSelection(), {
    hint: "⌘G",
    keywords: "combine together",
  }),
  cmd("ungroup", "Ungroup selection", "Arrange", () => api.ungroupSelection(), {
    hint: "⌘⇧G",
    keywords: "separate uncombine",
  }),
];

export const arrangeCommands = (api: BoardApi) => [
  ...alignCommands(api),
  ...reorderCommands(api),
];
