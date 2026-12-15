import { cmd, type BoardApi } from "./types";

export const toolCommands = (api: BoardApi) => [
  cmd("tool-select", "Select tool", "Tools", () => api.setTool("select"), {
    hint: "V",
  }),
  cmd("tool-hand", "Hand tool", "Tools", () => api.setTool("hand"), {
    hint: "H",
  }),
  cmd("tool-sticky", "Sticky tool", "Tools", () => api.setTool("sticky"), {
    hint: "S",
  }),
  cmd("tool-rect", "Rectangle tool", "Tools", () => api.setTool("rect"), {
    hint: "R",
  }),
  cmd("tool-ellipse", "Ellipse tool", "Tools", () => api.setTool("ellipse"), {
    hint: "O",
  }),
  cmd("tool-diamond", "Diamond tool", "Tools", () => api.setTool("diamond"), {
    hint: "D",
  }),
  cmd("tool-text", "Text tool", "Tools", () => api.setTool("text"), {
    hint: "T",
  }),
  cmd("tool-section", "Section tool", "Tools", () => api.setTool("section"), {
    hint: "F",
  }),
];

export const insertCommands = (
  api: BoardApi,
  onSearchImages: () => void,
  onSearchIcons: () => void,
) => [
  cmd(
    "insert-sticky",
    "New sticky note",
    "Insert",
    () => api.addObject("sticky"),
    { keywords: "add create note" },
  ),
  cmd("insert-rect", "New rectangle", "Insert", () => api.addObject("rect"), {
    keywords: "add create shape",
  }),
  cmd(
    "insert-ellipse",
    "New ellipse",
    "Insert",
    () => api.addObject("ellipse"),
    { keywords: "add create oval shape" },
  ),
  cmd(
    "insert-diamond",
    "New diamond",
    "Insert",
    () => api.addObject("diamond"),
    { keywords: "add create prism shape" },
  ),
  cmd("insert-text", "New text", "Insert", () => api.addObject("text"), {
    keywords: "add create copy",
  }),
  cmd(
    "insert-section",
    "New section",
    "Insert",
    () => api.addObject("section"),
    { keywords: "frame group area container" },
  ),
  cmd("insert-image", "Search images", "Insert", onSearchImages, {
    keywords: "photo picture web stock",
  }),
  cmd("insert-icon", "Insert icon", "Insert", onSearchIcons, {
    keywords: "icon logo symbol iconify glyph",
  }),
  cmd("insert-code", "New code block", "Insert", () => api.addCodeBlock(), {
    keywords: "code snippet fenced developer",
  }),
];
