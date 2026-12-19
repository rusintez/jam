import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactVersion,
} from "@uikit/shell-api/contracts";
import {
  ExternalLinkIcon,
  MessageSquarePlusIcon,
  MonitorIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";

export type IDevice = "desktop" | "tablet" | "mobile";

const DEVICES: Array<{
  id: IDevice;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "desktop", label: "Desktop", icon: <MonitorIcon size={13} /> },
  { id: "tablet", label: "Tablet", icon: <TabletIcon size={13} /> },
  { id: "mobile", label: "Mobile", icon: <SmartphoneIcon size={13} /> },
];

function VersionSelect({
  detail,
  version,
  onVersion,
}: {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  onVersion: (versionId: string) => void;
}) {
  return (
    <select
      className="shell-studio-select"
      aria-label="Artifact version"
      value={version?.id ?? ""}
      onChange={event => onVersion(event.target.value)}
    >
      {detail.versions.map((item, index) => (
        <option key={item.id} value={item.id}>
          {index === 0 ? "Latest · " : "v"}
          {detail.versions.length - index} · {item.fileCount} files
        </option>
      ))}
    </select>
  );
}

function DeviceButtons({
  device,
  onDevice,
}: {
  device: IDevice;
  onDevice: (device: IDevice) => void;
}) {
  return (
    <div
      className="shell-studio-devices"
      role="group"
      aria-label="Preview size"
    >
      {DEVICES.map(option => (
        <button
          key={option.id}
          type="button"
          className="shell-studio-device"
          data-active={device === option.id}
          aria-label={option.label}
          title={option.label}
          onClick={() => onDevice(option.id)}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}

function PreviewTools({
  version,
  commentMode,
  onToggleCommentMode,
  onRefresh,
}: {
  version: IArtifactVersion | null;
  commentMode: boolean;
  onToggleCommentMode: () => void;
  onRefresh: () => void;
}) {
  return (
    <div className="shell-studio-tools">
      <button
        type="button"
        className="shell-studio-tool"
        data-active={commentMode}
        onClick={onToggleCommentMode}
        aria-label="Add viewport comment"
        title="Comment on preview"
      >
        <MessageSquarePlusIcon size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="shell-studio-tool"
        onClick={onRefresh}
        aria-label="Reload preview"
        title="Reload preview"
      >
        <RefreshCwIcon size={14} aria-hidden="true" />
      </button>
      {version ? (
        <a
          className="shell-studio-tool"
          href={version.previewUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Open preview in new tab"
          title="Open preview"
        >
          <ExternalLinkIcon size={14} aria-hidden="true" />
        </a>
      ) : null}
    </div>
  );
}

export function StudioPreviewToolbar({
  detail,
  version,
  device,
  commentMode,
  onVersion,
  onDevice,
  onToggleCommentMode,
  onRefresh,
}: {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  device: IDevice;
  commentMode: boolean;
  onVersion: (versionId: string) => void;
  onDevice: (device: IDevice) => void;
  onToggleCommentMode: () => void;
  onRefresh: () => void;
}) {
  return (
    <div className="shell-studio-toolbar">
      <VersionSelect detail={detail} version={version} onVersion={onVersion} />
      <DeviceButtons device={device} onDevice={onDevice} />
      <PreviewTools
        version={version}
        commentMode={commentMode}
        onToggleCommentMode={onToggleCommentMode}
        onRefresh={onRefresh}
      />
    </div>
  );
}
