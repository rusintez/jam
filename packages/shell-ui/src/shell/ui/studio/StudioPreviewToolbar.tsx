import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactVersion,
} from "@uikit/shell-api/contracts";
import {
  ExternalLinkIcon,
  MonitorIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { IStudioCommentsState } from "./useStudioComments";
import { StudioCommentMenu } from "./StudioCommentMenu";
import { StudioHeader } from "./StudioHeader";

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
  const items = detail.versions.map((item, index) => ({
    value: item.id,
    label: `v${detail.versions.length - index}`,
  }));
  return (
    <Select
      items={items}
      value={version?.id ?? null}
      onValueChange={value => {
        if (value) onVersion(value);
      }}
    >
      <SelectTrigger
        size="sm"
        className="shell-studio-select"
        aria-label="Artifact version"
      >
        <SelectValue placeholder="Version" />
      </SelectTrigger>
      <SelectContent>
        {items.map(item => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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

type IPreviewToolsProps = {
  version: IArtifactVersion | null;
  comments: IStudioCommentsState;
  onRefresh: () => void;
};

function PreviewTools(props: IPreviewToolsProps) {
  return (
    <div className="shell-studio-tools">
      <StudioCommentMenu comments={props.comments} />
      <button
        type="button"
        className="shell-studio-tool"
        onClick={props.onRefresh}
        aria-label="Reload preview"
        title="Reload preview"
      >
        <RefreshCwIcon size={14} aria-hidden="true" />
      </button>
      {props.version ? (
        <a
          className="shell-studio-tool"
          href={props.version.previewUrl}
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
  comments,
  onVersion,
  onDevice,
  onRefresh,
  onClose,
}: IPreviewToolsProps & {
  detail: IArtifactDetail;
  device: IDevice;
  onVersion: (versionId: string) => void;
  onDevice: (device: IDevice) => void;
  onClose: () => void;
}) {
  return (
    <StudioHeader onClose={onClose}>
      <VersionSelect detail={detail} version={version} onVersion={onVersion} />
      <DeviceButtons device={device} onDevice={onDevice} />
      <PreviewTools
        version={version}
        comments={comments}
        onRefresh={onRefresh}
      />
    </StudioHeader>
  );
}
