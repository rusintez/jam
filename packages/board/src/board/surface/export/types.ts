import type * as React from "react";
import type { IBoardCloud } from "../../app-types";
import type { BoardApi, BoardState } from "../board-types";

export type IExportArgs = {
  api: BoardApi;
  state: BoardState;
  cloud?: IBoardCloud;
  docId?: string;
  readOnly: boolean;
};

export type IExportActionsArgs = {
  title: string;
  captureBoard: () => Promise<HTMLCanvasElement>;
  setExporting: React.Dispatch<React.SetStateAction<boolean>>;
  setExportError: React.Dispatch<React.SetStateAction<string>>;
};

export type IThumbnailQueueArgs = {
  cloud?: IBoardCloud;
  docId?: string;
  readOnly: boolean;
  hasObjects: boolean;
  makeThumbnail: () => Promise<Blob | null>;
  disposed: React.RefObject<boolean>;
};

export type IThumbnailFrame = {
  shell: HTMLDivElement;
  clone: HTMLElement;
  images: HTMLImageElement[];
};
