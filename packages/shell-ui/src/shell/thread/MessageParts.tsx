import * as React from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Button } from "@ui-sdk/react/button";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  CalendarClockIcon,
  ChevronDownIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  LayoutDashboardIcon,
  PaperclipIcon,
  SearchIcon,
  SparklesIcon,
  TerminalIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { friendlyThought, friendlyToolLabel } from "../engine/friendly";
import { MarkdownDialog, MarkdownDocument } from "./markdown";
import { WidgetView } from "./Widgets";
import { detectWeatherWidget } from "./widget-detect";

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
  <MarkdownDocument markdown={part.markdown} />
);

const ThoughtPart = ({ part }: IPartProps<"thought">) => {
  const label = friendlyThought(part.text, part.status);
  return (
    <Collapsible
      className="shell-activity shell-thought"
      data-status={part.status}
    >
      <CollapsibleTrigger>
        <span className="shell-activity-icon" aria-hidden="true">
          <SparklesIcon size={14} />
        </span>
        <span className="shell-activity-label">
          <span>{label.title}</span>
          {label.detail ? (
            <span className="shell-activity-snippet">· {label.detail}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="shell-activity-panel">
        <p>{part.text}</p>
      </CollapsiblePanel>
    </Collapsible>
  );
};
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

const TOOL_ICONS: Record<string, LucideIcon> = {
  sandbox_exec: TerminalIcon,
  sandbox_read: FileTextIcon,
  sandbox_write: FileTextIcon,
  sandbox_list: FileTextIcon,
  sandbox_delete: FileTextIcon,
  web_search: SearchIcon,
  web_fetch: GlobeIcon,
  publish_artifact: GlobeIcon,
  expose_port: GlobeIcon,
  list_sites: GlobeIcon,
  remove_site: GlobeIcon,
  schedule_create: CalendarClockIcon,
  schedule_list: CalendarClockIcon,
  schedule_cancel: CalendarClockIcon,
  attach_file: PaperclipIcon,
  set_style_guide: FileTextIcon,
};

const toolStatusText = (
  status: Extract<IMessagePart, { type: "tool" }>["status"],
) => {
  if (status === "running") return "Working…";
  if (status === "error") return "Couldn’t finish";
  return "";
};

const ToolPart = ({ part }: IPartProps<"tool">) => {
  const Icon = TOOL_ICONS[part.name] ?? WrenchIcon;
  const statusText = toolStatusText(part.status);
  return (
    <Collapsible
      className="shell-activity shell-tool"
      data-status={part.status}
    >
      <CollapsibleTrigger>
        <span className="shell-activity-icon" aria-hidden="true">
          <Icon size={14} />
        </span>
        <span className="shell-activity-label">
          {friendlyToolLabel(part.name, part.input, part.status)}
        </span>
        {statusText ? (
          <span className="shell-activity-status">
            <span className="shell-activity-dot" aria-hidden="true" />
            {statusText}
          </span>
        ) : null}
        <ChevronDownIcon
          className="shell-activity-chevron"
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="shell-tool-details">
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
        {!part.input && !part.output ? (
          <p className="shell-tool-empty">No extra details.</p>
        ) : null}
      </CollapsiblePanel>
    </Collapsible>
  );
};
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

const fileUrlOf = (id: string) => `/api/shell/files/${encodeURIComponent(id)}`;

const isMarkdownFile = (part: Extract<IMessagePart, { type: "file" }>) =>
  /\.(md|markdown)$/i.test(part.name) ||
  part.mime.toLowerCase().includes("markdown");

const FileSummary = ({ part }: IPartProps<"file">) => {
  const image = part.mime.startsWith("image/") && part.size <= 5 * 1024 * 1024;
  const url = fileUrlOf(part.id);
  return (
    <>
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
    </>
  );
};

const DownloadFileLink = ({ part }: IPartProps<"file">) => (
  <a
    className="shell-file-download"
    href={fileUrlOf(part.id)}
    download={part.name}
  >
    <DownloadIcon size={14} aria-hidden="true" />
    Download
  </a>
);

const RegularFilePart = ({ part }: IPartProps<"file">) => (
  <div className="shell-file-card">
    <FileSummary part={part} />
    <DownloadFileLink part={part} />
  </div>
);

const useMarkdownFilePreview = (fileId: string) => {
  const [markdown, setMarkdown] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const open = () => {
    if (loading) return;
    setLoading(true);
    setError("");
    void fetch(`${fileUrlOf(fileId)}?inline=1`)
      .then(async response => {
        if (!response.ok) throw new Error("Could not load markdown");
        return response.text();
      })
      .then(text => setMarkdown(text))
      .catch(nextError => {
        setError(
          nextError instanceof Error
            ? nextError.message
            : "Could not load markdown",
        );
      })
      .finally(() => setLoading(false));
  };
  return { markdown, setMarkdown, error, loading, open };
};

const MarkdownFilePart = ({ part }: IPartProps<"file">) => {
  const preview = useMarkdownFilePreview(part.id);
  return (
    <>
      <div className="shell-file-card">
        <FileSummary part={part} />
        {preview.error ? (
          <span className="shell-form-error" role="alert">
            {preview.error}
          </span>
        ) : null}
        <div className="shell-file-actions">
          <Button
            className="shell-file-download"
            disabled={preview.loading}
            onClick={preview.open}
          >
            <EyeIcon size={14} aria-hidden="true" />
            {preview.loading ? "Loading…" : "View"}
          </Button>
          <DownloadFileLink part={part} />
        </div>
      </div>
      {preview.markdown !== null ? (
        <MarkdownDialog
          open
          markdown={preview.markdown}
          fileName={part.name}
          onClose={() => preview.setMarkdown(null)}
        />
      ) : null}
    </>
  );
};
const FilePart = ({ part }: IPartProps<"file">) =>
  isMarkdownFile(part) ? (
    <MarkdownFilePart part={part} />
  ) : (
    <RegularFilePart part={part} />
  );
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

const WidgetPart = ({ part }: IPartProps<"widget">) => (
  <WidgetView widget={part.widget} />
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
  widget: WidgetPart,
};

function PartView({ part }: { part: IMessagePart }) {
  const View = PART_VIEWS[part.type] as React.ComponentType<{
    part: IMessagePart;
  }>;
  return <View part={part} />;
}

const weatherFallback = (parts: readonly IMessagePart[]) => {
  if (parts.some(part => part.type === "widget")) return null;
  const index = parts.findIndex(
    part =>
      part.type === "markdown" && Boolean(detectWeatherWidget(part.markdown)),
  );
  if (index === -1) return null;
  const part = parts[index];
  if (!part || part.type !== "markdown") return null;
  const widget = detectWeatherWidget(part.markdown);
  return widget ? { widget, index } : null;
};

export function MessageParts({
  parts,
  className = "",
}: {
  parts: readonly IMessagePart[];
  className?: string;
}) {
  const fallback = weatherFallback(parts);
  return (
    <div className={`shell-message-parts ${className}`.trim()}>
      {parts.map((part, index) => (
        <React.Fragment key={`${part.type}-${index}`}>
          {fallback?.index === index ? (
            <WidgetView widget={fallback.widget} />
          ) : null}
          <PartView part={part} />
        </React.Fragment>
      ))}
    </div>
  );
}
