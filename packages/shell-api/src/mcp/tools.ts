import { shellBoardTools } from "../boards/mcp";
import { shellConnectTools } from "../connect/tools";
import { shellManageTools } from "./tools-manage";
import { shellReadTools } from "./tools-read";
import type { IShellToolDefinition } from "./tools-base";

export const shellTools: IShellToolDefinition[] = [
  ...shellReadTools,
  ...shellManageTools,
  ...shellBoardTools,
  ...shellConnectTools,
];
