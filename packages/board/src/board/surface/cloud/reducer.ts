import type { ICloudState, IPendingCloudSave } from "./types";

export const createCloudState = (): ICloudState => ({
  cloudRev: 0,
  conflict: false,
  conflictAttempts: 0,
  retryTimer: null,
  retryDelay: 2_000,
  retrySave: () => undefined,
  ready: false,
  lastCloudSave: "",
  saveInFlight: false,
  saveAbort: null,
  disposed: false,
  pendingSave: null,
});

export type ICloudAction =
  | { type: "activate" }
  | { type: "dispose" }
  | { type: "set-ready"; ready: boolean }
  | { type: "set-retry-save"; retrySave: () => void }
  | { type: "reset-conflict" }
  | { type: "retry-cleared" }
  | { type: "retry-scheduled"; timer: number }
  | { type: "queue-save"; pending: IPendingCloudSave }
  | { type: "save-started"; abort: AbortController }
  | { type: "save-succeeded"; rev: number; serialized: string }
  | { type: "save-settled"; abort: AbortController }
  | { type: "conflict-detected" }
  | { type: "conflict-attempt" }
  | {
      type: "conflict-recovered";
      rev: number;
      lastCloudSave: string;
      pending: IPendingCloudSave;
    }
  | {
      type: "snapshot-restored";
      rev: number;
      lastCloudSave: string;
      pendingSave: IPendingCloudSave | null;
    }
  | { type: "retry-queued"; pending: IPendingCloudSave }
  | { type: "remote-snapshot"; rev?: number; serialized: string };

type ICloudTransition<K extends ICloudAction["type"]> = (
  state: ICloudState,
  action: Extract<ICloudAction, { type: K }>,
) => ICloudState;

const transitions: {
  [K in ICloudAction["type"]]: ICloudTransition<K>;
} = {
  activate: state => ({ ...state, disposed: false }),
  dispose: state => ({ ...state, disposed: true }),
  "set-ready": (state, action) => ({ ...state, ready: action.ready }),
  "set-retry-save": (state, action) => ({
    ...state,
    retrySave: action.retrySave,
  }),
  "reset-conflict": state => ({ ...state, conflict: false }),
  "retry-cleared": state => ({ ...state, retryTimer: null }),
  "retry-scheduled": (state, action) => ({
    ...state,
    retryTimer: action.timer,
    retryDelay: Math.min(state.retryDelay * 2, 30_000),
  }),
  "queue-save": (state, action) => ({
    ...state,
    pendingSave: action.pending,
  }),
  "save-started": (state, action) => ({
    ...state,
    pendingSave: null,
    saveInFlight: true,
    saveAbort: action.abort,
  }),
  "save-succeeded": (state, action) => ({
    ...state,
    cloudRev: action.rev,
    conflictAttempts: 0,
    retryTimer: null,
    retryDelay: 2_000,
    lastCloudSave: action.serialized,
  }),
  "save-settled": (state, action) => ({
    ...state,
    saveInFlight: false,
    saveAbort: state.saveAbort === action.abort ? null : state.saveAbort,
  }),
  "conflict-detected": state => ({ ...state, conflict: true }),
  "conflict-attempt": state => ({
    ...state,
    conflictAttempts: state.conflictAttempts + 1,
  }),
  "conflict-recovered": (state, action) => ({
    ...state,
    cloudRev: action.rev,
    lastCloudSave: action.lastCloudSave,
    pendingSave: action.pending,
    conflict: false,
  }),
  "snapshot-restored": (state, action) => ({
    ...state,
    cloudRev: action.rev,
    conflict: false,
    conflictAttempts: 0,
    retryTimer: null,
    retryDelay: 2_000,
    lastCloudSave: action.lastCloudSave,
    pendingSave: action.pendingSave,
    ready: true,
  }),
  "retry-queued": (state, action) => ({
    ...state,
    retryDelay: 2_000,
    pendingSave: action.pending,
  }),
  "remote-snapshot": (state, action) => ({
    ...state,
    cloudRev: action.rev ?? state.cloudRev,
    lastCloudSave: action.serialized,
  }),
};

export const reduceCloudState = (
  state: ICloudState,
  action: ICloudAction,
): ICloudState => {
  const transition = transitions[action.type] as (
    state: ICloudState,
    action: ICloudAction,
  ) => ICloudState;
  return transition(state, action);
};

export const applyCloudAction = (state: ICloudState, action: ICloudAction) => {
  Object.assign(state, reduceCloudState(state, action));
};
