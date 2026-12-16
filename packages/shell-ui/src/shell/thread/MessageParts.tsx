import * as React from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  ImageIcon,
  LayoutDashboardIcon,
} from "lucide-react";
import { sandboxToolLabel } from "../engine/sandboxes";
import { MarkdownText } from "./markdown";

const statusLabel: Record<string, string> = {
  running: "Running",
  done: "Done",
  error: "Error",
  pending: "Pending",
  approved: "Approved",
  denied: "Denied",
};

type IPartProps<T extends IMessagePart["type"]> = {
  part: Extract<IMessagePart, { type: T }>;
};

const TextPart = ({ part }: IPartProps<"text">) => (
  <p className="shell-message-text">{part.text}</p>
);

const MarkdownPart = ({ part }: IPartProps<"markdown">) => (
  <MarkdownText markdown={part.markdown} />
);

const ThoughtPart = ({ part }: IPartProps<"thought">) => (
  <Collapsible
    className="shell-thought"
    defaultOpen={part.status === "streaming"}
  >
    <CollapsibleTrigger>
      <span>
        {part.status === "streaming" ? "Thinking…" : "Thought process"}
      </span>
      <ChevronDownIcon
        className="shell-thought-chevron"
        size={14}
        aria-hidden="true"
      />
    </CollapsibleTrigger>
    <CollapsiblePanel>
      <p>{part.text}</p>
    </CollapsiblePanel>
  </Collapsible>
);

const ProgressPart = ({ part }: IPartProps<"progress">) => (
  <div className="shell-progress">
    <div className="shell-progress-label">
      <span>{part.text}</span>
      {part.percent !== undefined ? <span>{part.percent}%</span> : null}
    </div>
    <div className="shell-progress-track">
      <div
        className="shell-progress-bar"
        style={{ width: `${part.percent ?? 35}%` }}
      />
    </div>
  </div>
);

const ToolPart = ({ part }: IPartProps<"tool">) => (
  <div className="shell-tool-card" data-status={part.status}>
    <div className="shell-tool-head">
      <span className="shell-tool-dot" aria-hidden="true" />
      <code>{sandboxToolLabel(part.name)}</code>
      <span className="shell-pill">
        {statusLabel[part.status] ?? part.status}
      </span>
    </div>
    {part.input ? (
      <pre className="shell-tool-code">
        <span className="shell-tool-key">in</span>
        <span className="shell-tool-value">{part.input}</span>
      </pre>
    ) : null}
    {part.output ? (
      <pre className="shell-tool-code">
        <span className="shell-tool-key">out</span>
        <span className="shell-tool-value">{part.output}</span>
      </pre>
    ) : null}
  </div>
);

const ApprovalPart = ({ part }: IPartProps<"approval_request">) => (
  <div className="shell-approval-card">
    <div className="shell-approval-head">
      <strong>{part.title}</strong>
      <span className="shell-pill">
        {statusLabel[part.status] ?? part.status}
      </span>
    </div>
    <p>{part.description}</p>
  </div>
);

const ArtifactPart = ({ part }: IPartProps<"artifact">) => (
  <div className="shell-artifact-card">
    <span className="shell-artifact-icon" aria-hidden="true">
      <FileTextIcon size={14} />
    </span>
    <span className="shell-artifact-copy">
      <strong>{part.title}</strong>
      <span>{part.kind.replace("_", " ")}</span>
    </span>
    {part.url ? (
      <a href={part.url} target="_blank" rel="noreferrer">
        Open
      </a>
    ) : (
      <span className="shell-pill">Artifact</span>
    )}
  </div>
);

const JamEmbedPart = ({ part }: IPartProps<"jam_board_embed">) => (
  <div className="shell-jam-embed">
    <span className="shell-jam-grid" aria-hidden="true">
      <LayoutDashboardIcon size={16} />
    </span>
    <div>
      <strong>{part.title ?? "Jam board"}</strong>
      <span>Embedded board adapter — coming later</span>
    </div>
  </div>
);

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const FilePart = ({ part }: IPartProps<"file">) => {
  const url = `/api/shell/files/${encodeURIComponent(part.id)}`;
  const image = part.mime.startsWith("image/") && part.size <= 5 * 1024 * 1024;
  return (
    <div className="shell-file-card">
      {image ? (
        <img
          className="shell-file-preview"
          src={`${url}?inline=1`}
          alt={part.name}
          loading="lazy"
        />
      ) : (
        <span className="shell-file-icon" aria-hidden="true">
          {part.mime.startsWith("image/") ? (
            <ImageIcon size={16} />
          ) : (
            <FileTextIcon size={16} />
          )}
        </span>
      )}
      <div className="shell-file-copy">
        <strong>{part.name}</strong>
        <span>{formatBytes(part.size)}</span>
      </div>
      <a className="shell-file-download" href={url} download={part.name}>
        <DownloadIcon size={14} aria-hidden="true" />
        Download
      </a>
    </div>
  );
};

const ResourceCardPart = ({ part }: IPartProps<"resource_card">) => (
  <div className="shell-resource-card">
    <span className="shell-resource-icon" aria-hidden="true">
      <BoxIcon size={14} />
    </span>
    <span>
      <strong>{part.title}</strong>
      <span>{part.kind.replace("_", " ")}</span>
    </span>
  </div>
);

const PART_VIEWS: {
  [K in IMessagePart["type"]]: React.ComponentType<IPartProps<K>>;
} = {
  text: TextPart,
  markdown: MarkdownPart,
  thought: ThoughtPart,
  progress: ProgressPart,
  tool: ToolPart,
  approval_request: ApprovalPart,
  artifact: ArtifactPart,
  resource_card: ResourceCardPart,
  jam_board_embed: JamEmbedPart,
  file: FilePart,
};

function PartView({ part }: { part: IMessagePart }) {
  const View = PART_VIEWS[part.type] as React.ComponentType<{
    part: IMessagePart;
  }>;
  return <View part={part} />;
}

export function MessageParts({
  parts,
  className = "",
}: {
  parts: readonly IMessagePart[];
  className?: string;
}) {
  return (
    <div className={`shell-message-parts ${className}`.trim()}>
      {parts.map((part, index) => (
        <PartView part={part} key={`${part.type}-${index}`} />
      ))}
    </div>
  );
}
