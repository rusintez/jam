// Reduced model of the BoardApp cloud-save lifecycle. It verifies that saves
// are serialized, require a loaded board, and stop on a revision conflict.
let loaded = false;
let status: "loading" | "ready" | "saving" | "error" = "loading";
let dirty = false;
let pending = false;
let inFlight = false;
let conflict = false;
let tick = false;

export const load = () => {
  if (loaded || inFlight) return;
  loaded = true;
  status = "ready";
};

export const edit = () => {
  if (!loaded || conflict) return;
  dirty = true;
  if (!inFlight) status = "ready";
};

export const beginSave = () => {
  if (!loaded || (!dirty && !pending) || inFlight || conflict) return;
  dirty = false;
  pending = false;
  inFlight = true;
  status = "saving";
};

export const saveSuccess = () => {
  if (!inFlight) return;
  inFlight = false;
  status = "ready";
};

export const saveConflict = () => {
  if (!inFlight) return;
  inFlight = false;
  dirty = true;
  conflict = true;
  status = "error";
};

export const recover = () => {
  if (!conflict) return;
  conflict = false;
  dirty = true;
  status = "ready";
};

export const fail = () => {
  if (!inFlight) return;
  inFlight = false;
  dirty = true;
  status = "error";
};

export const retry = () => {
  if (status !== "error" || conflict || !dirty) return;
  pending = true;
  status = "ready";
};

export const noop = () => {
  tick = !tick;
};

export const noOverlappingSaves = () => !inFlight || status === "saving";

export const conflictStopsSaves = () => !conflict || (!inFlight && !pending);

export const savesRequireLoad = () => !inFlight || loaded;

export const errorsKeepWork = () => status !== "error" || dirty || conflict;
