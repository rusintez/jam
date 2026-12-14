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

export type ICloudRuntime = {
  stateRef: React.RefObject<BoardState>;
  cloudRev: React.RefObject<number>;
  conflictRef: React.RefObject<boolean>;
  conflictAttempts: React.RefObject<number>;
  retryTimer: React.RefObject<number | null>;
  retryDelay: React.RefObject<number>;
  retrySaveRef: React.RefObject<() => void>;
  cloudReady: React.RefObject<boolean>;
  lastCloudSave: React.RefObject<string>;
  saveInFlight: React.RefObject<boolean>;
  saveAbort: React.RefObject<AbortController | null>;
  disposed: React.RefObject<boolean>;
  pendingSave: React.RefObject<IPendingCloudSave | null>;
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
