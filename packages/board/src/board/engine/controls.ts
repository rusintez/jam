import type { ObjectKind, Tool } from "../model";
import type { ResizeHandle } from "./types";

export const toolKind = (tool: Tool): ObjectKind | null => {
  if (tool === "sticky") return "sticky";
  if (tool === "text") return "text";
  return null;
};

export const handleCursor: Record<ResizeHandle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};
