// Reduced model of one agent run. It verifies that terminal states are not
// overwritten by the resumed prompt path after an abort or timeout.
let status:
  | "idle"
  | "running"
  | "done"
  | "error"
  | "timeout"
  | "aborted"
  | "recovered" = "idle";
let aborted = false;
let timedOut = false;
let tick = false;

export const start = () => {
  if (status !== "idle") return;
  status = "running";
};

export const abort = () => {
  if (status !== "running") return;
  status = "aborted";
  aborted = true;
};

export const timeout = () => {
  if (status !== "running") return;
  status = "timeout";
  timedOut = true;
};

export const finishDone = () => {
  if (status !== "running") return;
  status = "done";
};

export const finishError = () => {
  if (status !== "running") return;
  status = "error";
};

export const recover = () => {
  if (status !== "running") return;
  status = "recovered";
};

export const noop = () => {
  tick = !tick;
};

export const abortedIsFinal = () => !aborted || status === "aborted";

export const timedOutIsFinal = () => !timedOut || status === "timeout";
