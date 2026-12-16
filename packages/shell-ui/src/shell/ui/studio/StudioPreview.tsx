/* oxlint-disable react/iframe-missing-sandbox */
import * as React from "react";
import type {
  IArtifactComment,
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

type IDevice = "desktop" | "tablet" | "mobile";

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

function PreviewPins({ comments }: { comments: readonly IArtifactComment[] }) {
  return (
    <>
      {comments.map(comment => {
        const { x, y } = comment.anchor;
        if (x === undefined || y === undefined) return null;
        return (
          <span
            key={comment.id}
            className="shell-studio-pin"
            data-status={comment.status}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={comment.body}
          >
            {comment.status === "resolved" ? "✓" : "•"}
          </span>
        );
      })}
    </>
  );
}

function CommentLayer({
  onPlaceComment,
}: {
  onPlaceComment: (x: number, y: number) => void;
}) {
  const place = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x =
      Math.round(((event.clientX - rect.left) / rect.width) * 1000) / 10;
    const y =
      Math.round(((event.clientY - rect.top) / rect.height) * 1000) / 10;
    onPlaceComment(
      Math.min(100, Math.max(0, x)),
      Math.min(100, Math.max(0, y)),
    );
  };
  return (
    <div
      className="shell-studio-comment-layer"
      onClick={place}
      role="button"
      tabIndex={0}
      aria-label="Click preview to place a comment"
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") onPlaceComment(50, 50);
      }}
    />
  );
}

function PreviewStage({
  detail,
  previewUrl,
  device,
  frameNonce,
  commentMode,
  comments,
  onPlaceComment,
}: {
  detail: IArtifactDetail;
  previewUrl: string;
  device: IDevice;
  frameNonce: number;
  commentMode: boolean;
  comments: readonly IArtifactComment[];
  onPlaceComment: (x: number, y: number) => void;
}) {
  return (
    <div className="shell-studio-stage-wrap">
      <div className="shell-studio-stage" data-device={device}>
        <iframe
          key={`${previewUrl}:${frameNonce}`}
          className="shell-studio-frame"
          src={previewUrl}
          title={detail.artifact.title}
          allow="clipboard-read; clipboard-write; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
        />
        {commentMode ? <CommentLayer onPlaceComment={onPlaceComment} /> : null}
        <PreviewPins comments={comments} />
      </div>
    </div>
  );
}

type IStudioPreviewProps = {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  comments: readonly IArtifactComment[];
  commentMode: boolean;
  onVersion: (versionId: string) => void;
  onPlaceComment: (x: number, y: number) => void;
  onToggleCommentMode: () => void;
};

export function StudioPreview({
  detail,
  version,
  comments,
  commentMode,
  onVersion,
  onPlaceComment,
  onToggleCommentMode,
}: IStudioPreviewProps) {
  const [device, setDevice] = React.useState<IDevice>("desktop");
  const [frameNonce, setFrameNonce] = React.useState(0);
  const previewUrl = version?.previewUrl ?? detail.artifact.previewUrl;
  if (!previewUrl) {
    return (
      <div className="shell-studio-empty-preview">
        <p>No preview for this artifact yet.</p>
      </div>
    );
  }
  return (
    <div className="shell-studio-preview">
      <div className="shell-studio-toolbar">
        <VersionSelect
          detail={detail}
          version={version}
          onVersion={onVersion}
        />
        <DeviceButtons device={device} onDevice={setDevice} />
        <PreviewTools
          version={version}
          commentMode={commentMode}
          onToggleCommentMode={onToggleCommentMode}
          onRefresh={() => setFrameNonce(value => value + 1)}
        />
      </div>
      <PreviewStage
        detail={detail}
        previewUrl={previewUrl}
        device={device}
        frameNonce={frameNonce}
        commentMode={commentMode}
        comments={comments}
        onPlaceComment={onPlaceComment}
      />
    </div>
  );
}
