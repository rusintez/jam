import type * as React from "react";
import type { IBoardCloud } from "../../app-types";
import type { BoardStateDoc } from "../../model";
import type { BoardApi, BoardState } from "../board-types";

export type ICloudStatus = "idle" | "loading" | "ready" | "saving" | "error";

export type ICloudContext = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
};

export type ICloudState = {
  cloudRev: number;
  conflict: boolean;
  conflictAttempts: number;
  retryTimer: number | null;
  retryDelay: number;
  retrySave: () => void;
  ready: boolean;
  lastCloudSave: string;
  saveInFlight: boolean;
  saveAbort: AbortController | null;
  disposed: boolean;
  pendingSave: IPendingCloudSave | null;
};

export type ICloudRuntime = {
  stateRef: React.RefObject<BoardState>;
  state: ICloudState;
  onSavedRef: React.RefObject<((serialized: string) => void) | undefined>;
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>;
  setCloudConflict: React.Dispatch<React.SetStateAction<boolean>>;
  setCloudLoaded: React.Dispatch<React.SetStateAction<boolean>>;
};

export type IPendingCloudSave = {
  snapshot: BoardStateDoc;
  serialized: string;
};

export type ICloudSyncArgs = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
  state: BoardState;
  stateRef: React.RefObject<BoardState>;
  onSaved?: (serialized: string) => void;
};

export type ICloudRuntimeArgs = {
  stateRef: React.RefObject<BoardState>;
  onSavedRef: React.RefObject<((serialized: string) => void) | undefined>;
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>;
  setCloudConflict: React.Dispatch<React.SetStateAction<boolean>>;
  setCloudLoaded: React.Dispatch<React.SetStateAction<boolean>>;
};
