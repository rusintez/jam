import type { IThreadEvent, IWorkspaceEvent } from "@uikit/shell-api/contracts";

export const shouldApplyThreadEvent = (lastSeq: number, event: IThreadEvent) =>
  event.seq > lastSeq;

export const mergeThreadEvents = (
  existing: readonly IThreadEvent[],
  incoming: readonly IThreadEvent[],
): IThreadEvent[] => {
  const bySeq = new Map<number, IThreadEvent>();
  for (const event of [...existing, ...incoming]) {
    bySeq.set(event.seq, event);
  }
  return [...bySeq.values()].toSorted((a, b) => a.seq - b.seq);
};

export const lastThreadSeq = (events: readonly IThreadEvent[]) =>
  events.reduce((max, event) => Math.max(max, event.seq), 0);

export const applyWorkspaceEvent = (
  rowUpdater: (event: IWorkspaceEvent) => void,
  event: IWorkspaceEvent,
) => {
  rowUpdater(event);
};
