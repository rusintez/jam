import * as React from "react";
import { Button } from "@/components/ui/button";
import type { ISchedule } from "@uikit/shell-api/contracts";
import { CalendarClockIcon, RefreshCwIcon } from "lucide-react";
import {
  scheduleRecurrenceLabel,
  scheduleRunText,
} from "../../engine/schedules";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update schedules";

const useThreadSchedules = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number,
) => {
  const [schedules, setSchedules] = React.useState<ISchedule[] | null>(null);
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!transport.listThreadSchedules) return;
    transport
      .listThreadSchedules(threadId)
      .then(next => {
        setSchedules(next.schedules);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [transport, threadId]);
  React.useEffect(() => {
    if (refreshKey < 0) return;
    load();
  }, [load, refreshKey]);
  const cancel = React.useCallback(
    async (schedule: ISchedule) => {
      if (!transport.cancelThreadSchedule) {
        throw new Error("Cancelling schedules is unavailable");
      }
      await transport.cancelThreadSchedule(threadId, schedule.id);
      load();
    },
    [load, threadId, transport],
  );
  return { schedules, error, load, cancel };
};

function ScheduleEntry({
  schedule,
  canCancel,
  cancelling,
  onCancel,
}: {
  schedule: ISchedule;
  canCancel: boolean;
  cancelling: boolean;
  onCancel: () => void;
}) {
  return (
    <article className="shell-context-schedule">
      <span className="shell-context-schedule-icon" aria-hidden="true">
        <CalendarClockIcon size={13} />
      </span>
      <div className="shell-context-schedule-copy">
        <strong>{schedule.title}</strong>
        <p>{schedule.prompt}</p>
        <span className="shell-context-schedule-meta">
          {scheduleRecurrenceLabel(schedule.recurrence)} · {schedule.timezone} ·
          next {scheduleRunText(schedule.nextRunAt)}
        </span>
        {canCancel ? (
          <Button
            onClick={onCancel}
            disabled={cancelling}
            aria-label={`Cancel ${schedule.title}`}
          >
            {cancelling ? "Cancelling…" : "Cancel"}
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function ScheduleEntries({
  schedules,
  canManage,
  cancellingId,
  onCancel,
}: {
  schedules: ISchedule[];
  canManage: (schedule: ISchedule) => boolean;
  cancellingId: string | null;
  onCancel: (schedule: ISchedule) => void;
}) {
  return (
    <div className="shell-context-schedules">
      {schedules.map(schedule => (
        <ScheduleEntry
          key={schedule.id}
          schedule={schedule}
          canCancel={canManage(schedule)}
          cancelling={cancellingId === schedule.id}
          onCancel={() => onCancel(schedule)}
        />
      ))}
    </div>
  );
}

function ContextSchedulesHead({
  count,
  onRefresh,
}: {
  count: number;
  onRefresh: () => void;
}) {
  return (
    <div className="shell-context-section-head">
      <h3>Schedules</h3>
      <div className="shell-context-schedule-tools">
        <span>{count}</span>
        <button
          type="button"
          className="shell-context-schedule-refresh"
          aria-label="Refresh schedules"
          title="Refresh schedules"
          onClick={onRefresh}
        >
          <RefreshCwIcon size={12} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function ContextSchedulesBody({
  schedules,
  principal,
  userId,
  cancellingId,
  onCancel,
}: {
  schedules: ISchedule[];
  principal: boolean;
  userId: string;
  cancellingId: string | null;
  onCancel: (schedule: ISchedule) => void;
}) {
  return (
    <ScheduleEntries
      schedules={schedules}
      canManage={schedule => principal || schedule.createdBy === userId}
      cancellingId={cancellingId}
      onCancel={onCancel}
    />
  );
}

const useScheduleCancellation = (
  cancel: (schedule: ISchedule) => Promise<void>,
) => {
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const [cancelError, setCancelError] = React.useState("");
  const run = async (schedule: ISchedule) => {
    setCancellingId(schedule.id);
    setCancelError("");
    try {
      await cancel(schedule);
    } catch (nextError) {
      setCancelError(errorText(nextError));
    } finally {
      setCancellingId(null);
    }
  };
  return { cancellingId, cancelError, run };
};

export function ContextSchedules({
  transport,
  threadId,
  userId,
  principal,
  refreshKey,
}: {
  transport: IShellTransport;
  threadId: string;
  userId: string;
  principal: boolean;
  refreshKey: number;
}) {
  const { schedules, error, load, cancel } = useThreadSchedules(
    transport,
    threadId,
    refreshKey,
  );
  const cancellation = useScheduleCancellation(cancel);
  const list = schedules ?? [];
  const message = cancellation.cancelError || error;
  if (!message && list.length === 0) return null;
  return (
    <section className="shell-context-section">
      <ContextSchedulesHead count={list.length} onRefresh={load} />
      {message ? (
        <p className="shell-form-error" role="alert">
          {message}
        </p>
      ) : null}
      {list.length > 0 ? (
        <ContextSchedulesBody
          schedules={list}
          principal={principal}
          userId={userId}
          cancellingId={cancellation.cancellingId}
          onCancel={schedule => void cancellation.run(schedule)}
        />
      ) : null}
    </section>
  );
}
