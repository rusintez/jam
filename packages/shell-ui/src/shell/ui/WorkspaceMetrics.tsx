import * as React from "react";
import type {
  IWorkspaceMetrics,
  IWorkspaceRuntime,
} from "@uikit/shell-api/contracts";
import { ActivityIcon, CpuIcon, HardDriveIcon } from "lucide-react";
import { sandboxStatusLabel } from "../engine/sandboxes";

const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

const percentOf = (used: number, total: number) =>
  total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

function MetricCard({
  label,
  value,
  detail,
  percent,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  percent: number;
  icon: React.ReactNode;
}) {
  return (
    <article className="shell-metric-card">
      <div className="shell-metric-head">
        <span className="shell-metric-label">
          <span className="shell-metric-icon" aria-hidden="true">
            {icon}
          </span>
          {label}
        </span>
        <strong>{value}</strong>
      </div>
      {detail ? <span className="shell-metric-detail">{detail}</span> : null}
      <div className="shell-metric-track">
        <div
          className="shell-metric-fill"
          style={{ width: `${Math.max(2, percent)}%` }}
        />
      </div>
    </article>
  );
}

function CpuCard({ metrics }: { metrics?: IWorkspaceMetrics }) {
  return (
    <MetricCard
      label="CPU"
      value={metrics ? `${Math.round(metrics.cpuPercent)}%` : "—"}
      detail={metrics ? `${metrics.cpuCores} vCPU` : undefined}
      percent={metrics?.cpuPercent ?? 0}
      icon={<CpuIcon size={14} />}
    />
  );
}

function MemoryCard({ metrics }: { metrics?: IWorkspaceMetrics }) {
  const percent = metrics
    ? percentOf(metrics.memoryUsedBytes, metrics.memoryTotalBytes)
    : 0;
  return (
    <MetricCard
      label="Memory"
      value={metrics ? `${percent}%` : "—"}
      detail={
        metrics
          ? `${formatBytes(metrics.memoryUsedBytes)} / ${formatBytes(metrics.memoryTotalBytes)}`
          : undefined
      }
      percent={percent}
      icon={<ActivityIcon size={14} />}
    />
  );
}

function DiskCard({ metrics }: { metrics?: IWorkspaceMetrics }) {
  const percent = metrics
    ? percentOf(metrics.diskUsedBytes, metrics.diskTotalBytes)
    : 0;
  return (
    <MetricCard
      label="Disk"
      value={metrics ? `${percent}%` : "—"}
      detail={
        metrics
          ? `${formatBytes(metrics.diskUsedBytes)} / ${formatBytes(metrics.diskTotalBytes)}`
          : undefined
      }
      percent={percent}
      icon={<HardDriveIcon size={14} />}
    />
  );
}

export function WorkspaceMetrics({
  runtime,
  status,
}: {
  runtime: IWorkspaceRuntime | null;
  status: string;
}) {
  const metrics = runtime?.metrics;
  return (
    <section className="shell-metrics-row" aria-label="Workspace utilization">
      <CpuCard metrics={metrics} />
      <MemoryCard metrics={metrics} />
      <DiskCard metrics={metrics} />
      <article className="shell-metric-card shell-metric-card-status">
        <div className="shell-metric-head">
          <span className="shell-metric-label">Status</span>
          <strong>{sandboxStatusLabel(runtime?.status ?? status)}</strong>
        </div>
        <span className="shell-metric-detail">
          {runtime?.hostname ?? "Workspace host"}
        </span>
      </article>
    </section>
  );
}
