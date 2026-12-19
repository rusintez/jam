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
  schedules: ISchedule[] | null;
  principal: boolean;
  userId: string;
  cancellingId: string | null;
  onCancel: (schedule: ISchedule) => void;
}) {
  if (schedules === null) {
    return (
      <div className="shell-context-empty">
        <p>Loading schedules…</p>
      </div>
    );
  }
  if (schedules.length === 0) {
    return (
      <div className="shell-context-empty">
        <p>No schedules in this thread.</p>
        <span>Ask Astra to set a reminder or recurring prompt here.</span>
      </div>
    );
  }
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
  return (
    <section className="shell-context-section">
      <ContextSchedulesHead count={schedules?.length ?? 0} onRefresh={load} />
      {error || cancellation.cancelError ? (
        <p className="shell-form-error" role="alert">
          {cancellation.cancelError || error}
        </p>
      ) : null}
      <ContextSchedulesBody
        schedules={schedules}
        principal={principal}
        userId={userId}
        cancellingId={cancellation.cancellingId}
        onCancel={schedule => void cancellation.run(schedule)}
      />
    </section>
  );
}
