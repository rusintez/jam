import type { IScheduleRecurrence } from "@uikit/shell-api/contracts";

export const scheduleRecurrenceLabel = (recurrence: IScheduleRecurrence) => {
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

export const scheduleRunText = (nextRunAt: number) => {
  try {
    return new Date(nextRunAt).toLocaleString();
  } catch {
    return new Date(nextRunAt).toISOString();
  }
};
