import type { IProject, IThreadSummary } from "@uikit/shell-api/contracts";

export type IShellProjectDialog =
  | { kind: "new" }
  | { kind: "edit"; project: IProject }
  | { kind: "archive"; project: IProject };

export type IShellThreadDialog =
  | { kind: "rename"; thread: IThreadSummary }
  | { kind: "archive"; thread: IThreadSummary };

const PROJECT_DIALOG_EVENT = "shell:project-dialog";
const THREAD_DIALOG_EVENT = "shell:thread-dialog";
const SESSIONS_DIALOG_EVENT = "shell:sessions-dialog";
const PERF_STATS_TOGGLE_EVENT = "shell:perf-stats-toggle";

export const openProjectDialog = (dialog: IShellProjectDialog) => {
  window.dispatchEvent(
    new CustomEvent<IShellProjectDialog>(PROJECT_DIALOG_EVENT, {
      detail: dialog,
    }),
  );
};

export const onProjectDialog = (
  handler: (dialog: IShellProjectDialog) => void,
) => {
  const listener = (event: Event) => {
    const dialog = (event as CustomEvent<IShellProjectDialog>).detail;
    if (dialog) handler(dialog);
  };
  window.addEventListener(PROJECT_DIALOG_EVENT, listener);
  return () => window.removeEventListener(PROJECT_DIALOG_EVENT, listener);
};

export const openThreadDialog = (dialog: IShellThreadDialog) => {
  window.dispatchEvent(
    new CustomEvent<IShellThreadDialog>(THREAD_DIALOG_EVENT, {
      detail: dialog,
    }),
  );
};

export const onThreadDialog = (
  handler: (dialog: IShellThreadDialog) => void,
) => {
  const listener = (event: Event) => {
    const dialog = (event as CustomEvent<IShellThreadDialog>).detail;
    if (dialog) handler(dialog);
  };
  window.addEventListener(THREAD_DIALOG_EVENT, listener);
  return () => window.removeEventListener(THREAD_DIALOG_EVENT, listener);
};

export const openSessionsDialog = () => {
  window.dispatchEvent(new Event(SESSIONS_DIALOG_EVENT));
};

export const onSessionsDialog = (handler: () => void) => {
  window.addEventListener(SESSIONS_DIALOG_EVENT, handler);
  return () => window.removeEventListener(SESSIONS_DIALOG_EVENT, handler);
};

export const togglePerfStats = () => {
  window.dispatchEvent(new Event(PERF_STATS_TOGGLE_EVENT));
};

export const onPerfStatsToggle = (handler: () => void) => {
  window.addEventListener(PERF_STATS_TOGGLE_EVENT, handler);
  return () => window.removeEventListener(PERF_STATS_TOGGLE_EVENT, handler);
};
