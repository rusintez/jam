import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { flow } from "../flow";
import type { Edge, EdgeStyle, NodeKind } from "../engine";

export type FlowApi = TypesOf<typeof flow>["api"];
export type FlowState = StateOf<typeof flow, "root">;
export type { Edge, EdgeStyle, NodeKind };
