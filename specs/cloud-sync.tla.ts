// Reduced model of the cloud reducer/engine sync lifecycle. It verifies that
// saves are serialized, require a ready board, stop on conflicts or disposal,
// and retain pending work after errors.
let ready = false;
let status: "loading" | "ready" | "saving" | "error" = "loading";
let dirty = false;
let pendingSave = false;
let saveInFlight = false;
let conflict = false;
let recoveryTried = false;
let disposed = false;
let tick = false;

export const load = () => {
  if (ready || saveInFlight) return;
  ready = true;
  status = "ready";
};

export const edit = () => {
  if (!ready || conflict || disposed) return;
  dirty = true;
  if (!saveInFlight) status = "ready";
};

export const beginSave = () => {
  if (
    !ready ||
    disposed ||
    (!dirty && !pendingSave) ||
    saveInFlight ||
    conflict
  ) {
    return;
  }
  dirty = false;
  pendingSave = false;
  saveInFlight = true;
  status = "saving";
};

export const saveSuccess = () => {
  if (!saveInFlight) return;
  saveInFlight = false;
  dirty = false;
  status = "ready";
};

export const saveConflict = () => {
  if (!saveInFlight) return;
  saveInFlight = false;
  dirty = true;
  conflict = true;
  status = "error";
};

export const recover = () => {
  if (!conflict || recoveryTried) return;
  recoveryTried = true;
  conflict = false;
  dirty = true;
  pendingSave = true;
  status = "ready";
};

export const fail = () => {
  if (!saveInFlight) return;
  saveInFlight = false;
  dirty = true;
  status = "error";
};

export const retry = () => {
  if (disposed || status !== "error" || conflict || !dirty) return;
  pendingSave = true;
  status = "ready";
};

export const dispose = () => {
  if (disposed) return;
  disposed = true;
  if (saveInFlight) {
    saveInFlight = false;
    dirty = true;
    status = "error";
  }
};

export const activate = () => {
  disposed = false;
};

export const noop = () => {
  tick = !tick;
};

export const noOverlappingSaves = () => !saveInFlight || status === "saving";

export const conflictStopsSaves = () =>
  !conflict || (!saveInFlight && !pendingSave);

export const savesRequireLoad = () => !saveInFlight || ready;

export const errorsKeepWork = () =>
  status !== "error" || dirty || conflict || pendingSave;

export const disposedStopsSaves = () => !disposed || !saveInFlight;
