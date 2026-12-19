import type { IThreadMessage, IThreadRun } from "@uikit/shell-api/contracts";

export type ITimelineRow =
  | {
      kind: "day";
      key: string;
      dayKey: string;
      label: string;
      timestamp: number;
    }
  | { kind: "message"; key: string; message: IThreadMessage }
  | { kind: "run"; key: string; run: IThreadRun };

const DAY_MS = 86_400_000;

const localDayParts = (timestamp: number) => {
  const date = new Date(timestamp);
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
};

export const dayKeyOf = (timestamp: number) => {
  const { year, month, day } = localDayParts(timestamp);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const localDayIndex = (timestamp: number) => {
  const { year, month, day } = localDayParts(timestamp);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
};

export const dayLabelOf = (timestamp: number, now = Date.now()) => {
  const diff = localDayIndex(now) - localDayIndex(timestamp);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const date = new Date(timestamp);
  const sameYear = localDayParts(now).year === localDayParts(timestamp).year;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
};

export const mergeThreadMessages = (
  older: readonly IThreadMessage[],
  newer: readonly IThreadMessage[],
) => {
  const byId = new Map<string, IThreadMessage>();
  for (const message of older) byId.set(message.id, message);
  for (const message of newer) byId.set(message.id, message);
  return [...byId.values()].toSorted(
    (a, b) =>
      a.seq - b.seq || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
};

export const buildTimelineRows = (
  messages: readonly IThreadMessage[],
  activeRun: IThreadRun | null,
  now = Date.now(),
): ITimelineRow[] => {
  const rows: ITimelineRow[] = [];
  let currentDay: string | null = null;
  const pushDay = (timestamp: number) => {
    const key = dayKeyOf(timestamp);
    if (key === currentDay) return;
    currentDay = key;
    rows.push({
      kind: "day",
      key: `day:${key}`,
      dayKey: key,
      label: dayLabelOf(timestamp, now),
      timestamp,
    });
  };
  for (const message of messages) {
    pushDay(message.createdAt);
    rows.push({
      kind: "message",
      key: `message:${message.id}`,
      message,
    });
  }
  if (activeRun) {
    pushDay(activeRun.startedAt);
    rows.push({ kind: "run", key: `run:${activeRun.id}`, run: activeRun });
  }
  return rows;
};

export const estimateTimelineRow = (row: ITimelineRow | undefined) => {
  if (!row) return 80;
  if (row.kind === "day") return 40;
  if (row.kind === "run") return 180;
  if (row.message.authorKind === "system") return 48;
  return 132;
};
