import type { TypesOf } from "@ui-sdk/core";
import type { board } from "../../board";

export type BoardApi = TypesOf<typeof board>["api"];

export type IconifyCollection = {
  name?: string;
  license?: { title?: string; url?: string };
};
