import type { BoardStateDoc } from "./model";

export type IPendingSave = {
  base: BoardStateDoc;
  local: BoardStateDoc;
  baseRev: number;
  savedAt: number;
};

const keyFor = (docId: string) => `uikit-board-pending-v1:${docId}`;

export function readPendingSave(docId: string): IPendingSave | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(keyFor(docId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IPendingSave>;
    if (
      !parsed.base ||
      !parsed.local ||
      typeof parsed.baseRev !== "number" ||
      typeof parsed.savedAt !== "number"
    ) {
      return null;
    }
    return parsed as IPendingSave;
  } catch {
    return null;
  }
}

export function writePendingSave(docId: string, pending: IPendingSave) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(keyFor(docId), JSON.stringify(pending));
  } catch {
    // Quota or privacy mode; the in-memory queue still works.
  }
}

export function clearPendingSave(docId: string) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(keyFor(docId));
  } catch {
    // Nothing useful to do.
  }
}
