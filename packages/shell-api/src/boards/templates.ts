import type { IBoardSnapshot, IBoardTemplate } from "../contracts";
import { applyBoardActions, type IBoardAction } from "./commands";

export const emptyBoardSnapshot = (title: string): IBoardSnapshot => ({
  doc: {
    version: 1,
    title,
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
});

const brainstormActions = (): IBoardAction[] => [
  { type: "add_text", id: "tpl-title", text: "Brainstorm", x: 0, y: -90 },
  {
    type: "add_sticky",
    id: "tpl-1",
    text: "Big idea",
    x: 0,
    y: 0,
    color: "#fef3c7",
  },
  {
    type: "add_sticky",
    id: "tpl-2",
    text: "User problem",
    x: 250,
    y: 0,
    color: "#dbeafe",
  },
  {
    type: "add_sticky",
    id: "tpl-3",
    text: "Next step",
    x: 500,
    y: 0,
    color: "#dcfce7",
  },
  { type: "add_connector", fromId: "tpl-1", toId: "tpl-2" },
  { type: "add_connector", fromId: "tpl-2", toId: "tpl-3" },
];

const kanbanActions = (): IBoardAction[] => [
  {
    type: "add_shape",
    id: "col-todo",
    kind: "rect",
    text: "",
    x: 0,
    y: 0,
    width: 300,
    height: 520,
    color: "#f8fafc",
  },
  {
    type: "add_shape",
    id: "col-doing",
    kind: "rect",
    text: "",
    x: 340,
    y: 0,
    width: 300,
    height: 520,
    color: "#f8fafc",
  },
  {
    type: "add_shape",
    id: "col-done",
    kind: "rect",
    text: "",
    x: 680,
    y: 0,
    width: 300,
    height: 520,
    color: "#f8fafc",
  },
  { type: "add_text", id: "hdr-todo", text: "To do", x: 20, y: 20 },
  { type: "add_text", id: "hdr-doing", text: "Doing", x: 360, y: 20 },
  { type: "add_text", id: "hdr-done", text: "Done", x: 700, y: 20 },
  {
    type: "add_sticky",
    id: "card-1",
    text: "First task",
    x: 20,
    y: 80,
    color: "#fef3c7",
  },
];

const retroActions = (): IBoardAction[] => [
  { type: "add_text", id: "retro-title", text: "Retrospective", x: 0, y: -90 },
  {
    type: "add_sticky",
    id: "retro-1",
    text: "What went well",
    x: 0,
    y: 0,
    color: "#dcfce7",
  },
  {
    type: "add_sticky",
    id: "retro-2",
    text: "What to improve",
    x: 250,
    y: 0,
    color: "#fee2e2",
  },
  {
    type: "add_sticky",
    id: "retro-3",
    text: "Action items",
    x: 500,
    y: 0,
    color: "#dbeafe",
  },
];

export const boardTemplateSnapshot = (
  title: string,
  template: IBoardTemplate = "blank",
): IBoardSnapshot => {
  if (template === "blank") return emptyBoardSnapshot(title);
  const actions =
    template === "brainstorm"
      ? brainstormActions()
      : template === "kanban"
        ? kanbanActions()
        : retroActions();
  return applyBoardActions(emptyBoardSnapshot(title), actions).snapshot;
};
