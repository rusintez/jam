import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactSummary,
  IArtifactVersion,
} from "@uikit/shell-api/contracts";
import {
  ChevronDownIcon,
  ExternalLinkIcon,
  MonitorIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { IStudioCommentsState } from "./useStudioComments";
import { StudioArtifactMenu } from "./StudioArtifactMenu";
import { StudioCommentMenu } from "./StudioCommentMenu";
import { StudioHeader } from "./StudioHeader";
import { ShareThreadButton } from "../thread/ShareDialog";
import { ShellViewContext } from "../shell-view-context";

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

function VersionMenuItems({
  items,
  version,
  onVersion,
}: {
  items: Array<{ value: string; label: string }>;
  version: IArtifactVersion | null;
  onVersion: (versionId: string) => void;
}) {
  return (
    <DropdownMenuRadioGroup
      value={version?.id ?? ""}
      onValueChange={value => {
        if (value) onVersion(value);
      }}
    >
      {items.map(item => (
        <DropdownMenuRadioItem
          key={item.value}
          value={item.value}
          aria-label={item.label}
          closeOnClick
        >
          {item.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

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
  const currentLabel =
    items.find(item => item.value === version?.id)?.label ?? "Version";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="shell-studio-tool shell-studio-menu-trigger shell-studio-version-trigger"
            aria-label="Artifact version"
            title={`Artifact version: ${currentLabel}`}
          >
            <span>{currentLabel}</span>
            <ChevronDownIcon size={10} aria-hidden="true" />
          </button>
        }
      />
      <DropdownMenuContent
        className="shell-studio-version-menu"
        align="end"
        sideOffset={6}
      >
        <VersionMenuItems
          items={items}
          version={version}
          onVersion={onVersion}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DeviceMenuItems({
  device,
  onDevice,
}: {
  device: IDevice;
  onDevice: (device: IDevice) => void;
}) {
  return (
    <DropdownMenuRadioGroup
      value={device}
      onValueChange={value => {
        if (value === "desktop" || value === "tablet" || value === "mobile") {
          onDevice(value);
        }
      }}
    >
      {DEVICES.map(option => (
        <DropdownMenuRadioItem
          key={option.id}
          value={option.id}
          aria-label={option.label}
          closeOnClick
        >
          {option.icon}
          {option.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

function DeviceDropdown({
  device,
  onDevice,
}: {
  device: IDevice;
  onDevice: (device: IDevice) => void;
}) {
  const current = DEVICES.find(option => option.id === device) ?? DEVICES[0]!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="shell-studio-tool shell-studio-menu-trigger"
            aria-label={`Preview device: ${current.label}`}
            title={`Preview device: ${current.label}`}
          >
            {current.icon}
            <ChevronDownIcon size={10} aria-hidden="true" />
          </button>
        }
      />
      <DropdownMenuContent
        className="shell-studio-device-menu"
        align="end"
        sideOffset={6}
      >
        <DeviceMenuItems device={device} onDevice={onDevice} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type IPreviewToolsProps = {
  version: IArtifactVersion | null;
  comments: IStudioCommentsState;
  artifactId: string;
};

function PreviewTools(props: IPreviewToolsProps) {
  const shellView = React.useContext(ShellViewContext);
  return (
    <div className="shell-studio-tools">
      <StudioCommentMenu comments={props.comments} />
      {shellView ? (
        <ShareThreadButton
          state={shellView.state}
          api={shellView.api}
          transport={shellView.transport}
          artifactId={props.artifactId}
        />
      ) : null}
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
  artifacts,
  onVersion,
  onDevice,
  onSelectArtifact,
  onClose,
}: Omit<IPreviewToolsProps, "artifactId"> & {
  detail: IArtifactDetail;
  device: IDevice;
  artifacts: readonly IArtifactSummary[];
  onVersion: (versionId: string) => void;
  onDevice: (device: IDevice) => void;
  onSelectArtifact: (artifactId: string) => void;
  onClose: () => void;
}) {
  return (
    <StudioHeader onClose={onClose}>
      <StudioArtifactMenu
        artifacts={artifacts}
        selectedId={detail.artifact.id}
        onSelect={onSelectArtifact}
      />
      <VersionSelect detail={detail} version={version} onVersion={onVersion} />
      <DeviceDropdown device={device} onDevice={onDevice} />
      <PreviewTools
        version={version}
        comments={comments}
        artifactId={detail.artifact.id}
      />
    </StudioHeader>
  );
}
