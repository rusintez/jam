import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IWorkspaceSchedule } from "@uikit/shell-api/contracts";
import { CalendarClockIcon } from "lucide-react";
import { scheduleRecurrenceLabel, scheduleRunText } from "../engine/schedules";

function ScheduleRow({
  schedule,
  cancelling,
  onCancel,
}: {
  schedule: IWorkspaceSchedule;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const target =
    schedule.threadKind === "cos" ? "Chief of Staff" : schedule.threadTitle;
  return (
    <article className="shell-schedule-row">
      <span className="shell-schedule-icon" aria-hidden="true">
        <CalendarClockIcon size={16} />
      </span>
      <div className="shell-schedule-copy">
        <strong>{schedule.title}</strong>
        <p>{schedule.prompt}</p>
        <div className="shell-schedule-meta">
          <span>{target}</span>
          <span>{scheduleRecurrenceLabel(schedule.recurrence)}</span>
          <span>{schedule.timezone}</span>
          <span>next {scheduleRunText(schedule.nextRunAt)}</span>
        </div>
      </div>
      <Button
        onClick={onCancel}
        disabled={cancelling}
        aria-label={`Cancel ${schedule.title}`}
      >
        {cancelling ? "Cancelling…" : "Cancel"}
      </Button>
    </article>
  );
}

function ScheduleList({
  list,
  cancellingId,
  onCancel,
}: {
  list: IWorkspaceSchedule[];
  cancellingId: string | null;
  onCancel: (schedule: IWorkspaceSchedule) => void;
}) {
  return (
    <div className="shell-schedules-list">
      {list.map(schedule => (
        <ScheduleRow
          key={`${schedule.threadId}:${schedule.id}`}
          schedule={schedule}
          cancelling={cancellingId === schedule.id}
          onCancel={() => onCancel(schedule)}
        />
      ))}
    </div>
  );
}

const useCancelSchedule = (
  onCancel: (schedule: IWorkspaceSchedule) => Promise<void>,
) => {
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const cancel = async (schedule: IWorkspaceSchedule) => {
    setCancellingId(schedule.id);
    setError("");
    try {
      await onCancel(schedule);
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Could not cancel schedule",
      );
    } finally {
      setCancellingId(null);
    }
  };
  return { cancellingId, error, cancel };
};

export function SchedulesCategoryView({
  schedules,
  loading,
  onCancel,
}: {
  schedules: IWorkspaceSchedule[] | null;
  loading: boolean;
  onCancel: (schedule: IWorkspaceSchedule) => Promise<void>;
}) {
  const { cancellingId, error, cancel } = useCancelSchedule(onCancel);
  if (loading && !schedules) {
    return (
      <div className="shell-workspace-loading">
        <span className="shell-spinner" aria-hidden="true" />
        Loading schedules…
      </div>
    );
  }
  const list = schedules ?? [];
  if (list.length === 0) {
    return (
      <p className="shell-library-empty">
        No schedules for this workspace yet. Ask Astra in a thread to remind you
        or schedule a prompt — for example “remind me every weekday at 9am”.
      </p>
    );
  }
  return (
    <div className="shell-schedules-view">
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <ScheduleList
        list={list}
        cancellingId={cancellingId}
        onCancel={schedule => void cancel(schedule)}
      />
    </div>
  );
}
