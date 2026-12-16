import type { IScheduleRecurrence, IScheduleWeekday } from "../contracts";

const WEEKDAYS: IScheduleWeekday[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

type IZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: IScheduleWeekday;
};

export const isValidTimezone = (timezone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(0);
    return true;
  } catch {
    return false;
  }
};

const parseClock = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return { hour: hour ?? 0, minute: minute ?? 0 };
};

export const zonedParts = (ms: number, timezone: string): IZonedParts => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(new Date(ms));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find(part => part.type === type)?.value ?? "";
  const weekday = value("weekday").toLowerCase().slice(0, 3);
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")) % 24,
    minute: Number(value("minute")),
    weekday: (WEEKDAYS.includes(weekday as IScheduleWeekday)
      ? weekday
      : "sun") as IScheduleWeekday,
  };
};

export const zonedDateTimeToUtc = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string,
) => {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = zonedParts(guess, timezone);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );
    const diff = target - localAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
};

const dayParts = (year: number, month: number, day: number) => {
  const utc = new Date(Date.UTC(year, month - 1, day));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
    weekday: WEEKDAYS[utc.getUTCDay()]!,
  };
};

const wallClockDays = (
  recurrence: Exclude<
    IScheduleRecurrence,
    { type: "once" } | { type: "interval" }
  >,
) => {
  if (recurrence.type === "weekdays") {
    return new Set<IScheduleWeekday>(["mon", "tue", "wed", "thu", "fri"]);
  }
  if (recurrence.type === "weekly") return new Set(recurrence.days);
  return new Set(WEEKDAYS);
};

export const nextOccurrenceAfter = (
  recurrence: IScheduleRecurrence,
  timezone: string,
  afterMs: number,
): number | null => {
  if (recurrence.type === "once") return null;
  if (recurrence.type === "interval") {
    return afterMs + recurrence.everySeconds * 1000;
  }
  const allowed = wallClockDays(recurrence);
  const { hour, minute } = parseClock(recurrence.time);
  const start = zonedParts(afterMs, timezone);
  for (let offset = 0; offset <= 14; offset += 1) {
    const date = dayParts(start.year, start.month, start.day + offset);
    if (!allowed.has(date.weekday)) continue;
    const candidate = zonedDateTimeToUtc(
      date.year,
      date.month,
      date.day,
      hour,
      minute,
      timezone,
    );
    if (candidate > afterMs) return candidate;
  }
  return null;
};

export const firstOccurrence = (
  recurrence: IScheduleRecurrence,
  timezone: string,
  nowMs: number,
): number | null => {
  if (recurrence.type === "once") {
    return recurrence.at > nowMs ? recurrence.at : null;
  }
  return nextOccurrenceAfter(recurrence, timezone, nowMs);
};

export const recurrenceLabel = (recurrence: IScheduleRecurrence) => {
  if (recurrence.type === "once") return "Once";
  if (recurrence.type === "interval") {
    const seconds = recurrence.everySeconds;
    if (seconds % 3600 === 0) return `Every ${seconds / 3600}h`;
    if (seconds % 60 === 0) return `Every ${seconds / 60}m`;
    return `Every ${seconds}s`;
  }
  if (recurrence.type === "daily") return `Daily at ${recurrence.time}`;
  if (recurrence.type === "weekdays") {
    return `Weekdays at ${recurrence.time}`;
  }
  const days = recurrence.days
    .map(day => day.slice(0, 3).replace(/^./, c => c.toUpperCase()))
    .join(", ");
  return `${days} at ${recurrence.time}`;
};
