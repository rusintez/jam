import type * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { BoardObject as BoardObjectModel } from "../../model";
import type { board } from "../../board";

export type BoardApi = TypesOf<typeof board>["api"];
export type EditorRef = React.RefObject<HTMLDivElement | null>;
export type { BoardObjectModel };
