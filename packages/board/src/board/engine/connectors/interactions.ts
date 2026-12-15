import { createConnectorActions } from "./actions";
import { createConnectActions } from "./connect-actions";
import { createPathActions } from "./path-actions";
import { createReconnectActions } from "./reconnect-actions";
import type { IConnectorHost } from "./interaction-deps";

export type {
  IConnectorHost,
  IConnectorInteractionState,
} from "./interaction-deps";

export const createConnectorInteractions = (host: IConnectorHost) => ({
  ...createConnectorActions(host),
  ...createConnectActions(host),
  ...createPathActions(host),
  ...createReconnectActions(host),
});
