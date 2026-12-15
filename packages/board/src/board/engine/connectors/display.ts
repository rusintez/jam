import { connectorLabelPointFor } from "./label";
import {
  computeConnectorGeometry,
  draftPathFor,
  type BoxOf,
  type IConnectorState,
} from "./geometry";

export const createConnectorDisplay = (boxOf: BoxOf) => {
  const geometry = (state: IConnectorState, id: string) =>
    computeConnectorGeometry(state, id, boxOf);
  return {
    connectorPath: (state: IConnectorState, id: string) =>
      geometry(state, id)?.path ?? "",
    connectorLinePath: (state: IConnectorState, id: string) =>
      geometry(state, id)?.linePath ?? "",
    connectorMidpoint: (state: IConnectorState, id: string) =>
      geometry(state, id)?.mid ?? null,
    connectorRoute: (state: IConnectorState, id: string) =>
      geometry(state, id)?.points ?? [],
    connectorLabelPoint: (state: IConnectorState, id: string, at = 0.5) =>
      connectorLabelPointFor(state, id, boxOf, at),
    draftPath: (state: IConnectorState) => draftPathFor(state, boxOf),
  };
};
