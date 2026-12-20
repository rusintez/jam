import type { ToolRegistration } from "@earendil-works/pi-durable";
import { createBoardReadTools } from "./tool-read";
import { createBoardWriteTools } from "./tool-write";
import type { IBoardToolDeps } from "./tool-shared";

export type { IBoardToolDeps } from "./tool-shared";

export const createBoardToolRegistrations = (
  deps: IBoardToolDeps,
): ToolRegistration[] => [
  ...createBoardReadTools(deps),
  ...createBoardWriteTools(deps),
];
