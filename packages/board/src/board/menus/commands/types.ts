import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../../board";
import type { Command } from "../types";

export type BoardApi = TypesOf<typeof board>["api"];
export type BoardState = StateOf<typeof board, "root">;
export type CommandExtra = Partial<Pick<Command, "hint" | "keywords">>;
export type Connector = BoardState["doc"]["connectors"][number];

export const cmd = (
  id: string,
  label: string,
  group: string,
  run: () => void,
  extra: CommandExtra = {},
): Command => ({ id, label, group, run, ...extra });
