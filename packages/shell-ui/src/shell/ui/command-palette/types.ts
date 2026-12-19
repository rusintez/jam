import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IArtifactSummary,
  ICapabilities,
} from "@uikit/shell-api/contracts";
import type { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";

export type PaletteState = StateOf<typeof shell, "root">;
export type PaletteApi = TypesOf<typeof shell>["api"];

export type IPaletteProps = {
  state: PaletteState;
  api: PaletteApi;
  transport: IShellTransport;
  capabilities: ICapabilities;
  artifacts: readonly IArtifactSummary[] | null;
  canLoadAssets: boolean;
  openLibrary: (params?: Record<string, string>) => void;
  onSignOut: () => Promise<void>;
  run: (action: () => void | Promise<void>) => void;
};
