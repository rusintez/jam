import * as React from "react";
import { studioTargetFromUrl } from "../engine/studio-preview";
import { StudioFileButton } from "./StudioFileButton";
import { PreviewText, StudioLink } from "./StudioLink";
import {
  Sources,
  SourcesContent,
  SourcesTrigger,
  Source,
} from "@/components/ai-elements/sources";
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
  type IConfirmationApproval,
  type IConfirmationState,
} from "@/components/ai-elements/confirmation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { IMessagePart, ISource } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  DownloadIcon,
  EyeIcon,
  PanelRightOpenIcon,
  FileTextIcon,
  ImageIcon,
  LayoutDashboardIcon,
} from "lucide-react";
import {
  ActivityGroup,
  isActivityPart,
  ThoughtPart,
  ToolPart,
  type IActivityPart,
} from "./ActivityParts";
import { ImagePreviewDialog } from "./image-preview";
import { MarkdownDialog, MarkdownDocument } from "./markdown";
import { WidgetView } from "./Widgets";
import { detectWeatherWidget } from "./widget-detect";
import { useApprovalActions } from "./approval-context";
import { collectMessageSources, sourcesByUrl } from "../engine/sources";

const statusLabel: Record<string, string> = {
  running: "Running",
  done: "Done",
  error: "Error",
  pending: "Pending",
  approved: "Approved",
  denied: "Denied",
  expired: "Expired",
  cancelled: "Cancelled",
};

type IPartProps<T extends IMessagePart["type"]> = {
  part: Extract<IMessagePart, { type: T }>;
};

const TextPart = ({ part }: IPartProps<"text">) => (
  <p className="shell-message-text">
    <PreviewText text={part.text} />
  </p>
);

const MarkdownPart = ({
  part,
  sources,
}: IPartProps<"markdown"> & { sources?: ReadonlyMap<string, ISource> }) => (
  <MarkdownDocument markdown={part.markdown} sources={sources} />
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

function ApprovalActionsRow({
  onResolve,
}: {
  onResolve: (decision: "approved" | "denied") => Promise<void>;
}) {
  const [busy, setBusy] = React.useState<"approved" | "denied" | null>(null);
  const [error, setError] = React.useState("");
  const decide = (decision: "approved" | "denied") => {
    if (busy) return;
    setBusy(decision);
    setError("");
    void onResolve(decision)
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not resolve approval",
        );
      })
      .finally(() => setBusy(null));
  };
  return (
    <ConfirmationActions className="shell-approval-actions">
      <ConfirmationAction
        variant="default"
        disabled={Boolean(busy)}
        onClick={() => decide("approved")}
      >
        {busy === "approved" ? "Approving..." : "Approve"}
      </ConfirmationAction>
      <ConfirmationAction
        disabled={Boolean(busy)}
        onClick={() => decide("denied")}
      >
        {busy === "denied" ? "Denying..." : "Deny"}
      </ConfirmationAction>
      {error ? (
        <p className="shell-approval-error" role="alert">
          {error}
        </p>
      ) : null}
    </ConfirmationActions>
  );
}

type IApprovalPart = Extract<IMessagePart, { type: "approval_request" }>;

const approvalStateOf = (part: IApprovalPart): IConfirmationState =>
  part.status === "pending" ? "approval-requested" : "approval-responded";

const approvalOf = (part: IApprovalPart): IConfirmationApproval => ({
  id: part.approvalId,
  ...(part.status === "pending"
    ? {}
    : {
        approved: part.status === "approved",
        reason: part.reason ?? undefined,
      }),
});

const approvalDecisionText = (part: IApprovalPart) => {
  if (!part.decidedBy) return null;
  const label = statusLabel[part.status] ?? part.status;
  return `${label} by ${part.decidedBy}${part.reason ? `: ${part.reason}` : ""}`;
};

const ApprovalPart = ({ part }: IPartProps<"approval_request">) => {
  const actions = useApprovalActions();
  const decision = approvalDecisionText(part);
  return (
    <Confirmation
      className="shell-approval-card"
      data-status={part.status}
      state={approvalStateOf(part)}
      approval={approvalOf(part)}
    >
      <div className="shell-approval-head">
        <ConfirmationTitle className="shell-approval-title">
          <strong>{part.title}</strong>
          {part.risk ? (
            <Badge variant="secondary" className="shell-approval-risk">
              {part.risk}
            </Badge>
          ) : null}
        </ConfirmationTitle>
        <Badge variant="outline" className="shell-pill">
          {statusLabel[part.status] ?? part.status}
        </Badge>
      </div>
      <p className="shell-approval-description">{part.description}</p>
      {part.argsPreview ? (
        <pre className="shell-approval-args">{part.argsPreview}</pre>
      ) : null}
      <ConfirmationRequest>
        {actions.enabled ? (
          <ApprovalActionsRow
            onResolve={choice => actions.resolve(part.approvalId, choice)}
          />
        ) : (
          <p className="shell-approval-wait">Waiting for principal approval</p>
        )}
      </ConfirmationRequest>
      {decision ? (
        <>
          <ConfirmationAccepted>
            <p className="shell-approval-decision">{decision}</p>
          </ConfirmationAccepted>
          <ConfirmationRejected>
            <p className="shell-approval-decision">{decision}</p>
          </ConfirmationRejected>
        </>
      ) : null}
    </Confirmation>
  );
};

const ArtifactPart = ({ part }: IPartProps<"artifact">) => {
  const target = (part.url ? studioTargetFromUrl(part.url) : null) ?? {
    artifactId: part.id,
  };
  return (
    <StudioLink
      className="shell-artifact-card"
      href={part.url}
      studioTarget={target}
      label={`Open ${part.title} in Studio`}
    >
      <span className="shell-artifact-icon" aria-hidden="true">
        <FileTextIcon size={14} />
      </span>
      <span className="shell-artifact-copy">
        <strong>{part.title}</strong>
        <span>{part.kind.replace("_", " ")}</span>
      </span>
      <span className="shell-artifact-open">
        <PanelRightOpenIcon size={14} aria-hidden="true" />
      </span>
    </StudioLink>
  );
};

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
    aria-label={`Download ${part.name}`}
    title="Download"
  >
    <DownloadIcon size={14} aria-hidden="true" />
  </a>
);

const RegularFilePart = ({ part }: IPartProps<"file">) => (
  <div className="shell-file-card">
    <FileSummary part={part} />
    <DownloadFileLink part={part} />
  </div>
);

const ImageFilePart = ({ part }: IPartProps<"file">) => {
  const [open, setOpen] = React.useState(false);
  const url = fileUrlOf(part.id);
  return (
    <>
      <div className="shell-file-card">
        <FileSummary part={part} />
        <div className="shell-file-actions">
          <Button
            className="shell-file-download"
            onClick={() => setOpen(true)}
            aria-label={`Preview ${part.name}`}
            title="Preview"
          >
            <EyeIcon size={14} aria-hidden="true" />
          </Button>
          <DownloadFileLink part={part} />
        </div>
      </div>
      {open ? (
        <ImagePreviewDialog
          name={part.name}
          subtitle={`Image preview · ${formatBytes(part.size)}`}
          src={`${url}?inline=1`}
          downloadUrl={url}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
};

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
  const [studioError, setStudioError] = React.useState("");
  const error = preview.error || studioError;
  return (
    <>
      <div className="shell-file-card">
        <StudioFileButton
          fileId={part.id}
          className="shell-file-main"
          label={`Open ${part.name} in Studio`}
          onError={setStudioError}
        >
          <FileSummary part={part} />
        </StudioFileButton>
        {error ? (
          <span className="shell-form-error" role="alert">
            {error}
          </span>
        ) : null}
        <div className="shell-file-actions">
          <Button
            className="shell-file-download"
            disabled={preview.loading}
            onClick={preview.open}
            aria-label={`View ${part.name}`}
            title={preview.loading ? "Loading…" : "View"}
          >
            <EyeIcon size={14} aria-hidden="true" />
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
  ) : part.mime.toLowerCase().startsWith("image/") ? (
    <ImageFilePart part={part} />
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

const SystemPart = ({ part }: IPartProps<"system">) => (
  <span className="shell-message-text">{part.text}</span>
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
  system: SystemPart,
};

function PartView({
  part,
  sources,
}: {
  part: IMessagePart;
  sources: ReadonlyMap<string, ISource>;
}) {
  if (part.type === "markdown") {
    return <MarkdownPart part={part} sources={sources} />;
  }
  const View = PART_VIEWS[part.type] as React.ComponentType<{
    part: IMessagePart;
  }>;
  return <View part={part} />;
}

function MessageSources({ sources }: { sources: readonly ISource[] }) {
  if (sources.length === 0) return null;
  return (
    <Sources className="shell-message-sources">
      <SourcesTrigger count={sources.length} />
      <SourcesContent>
        {sources.map(source => (
          <Source key={source.url} href={source.url} title={source.title} />
        ))}
      </SourcesContent>
    </Sources>
  );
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

type IRenderItem =
  | { kind: "part"; part: IMessagePart; index: number }
  | { kind: "activity"; parts: IActivityPart[]; index: number };

const collectActivity = (parts: readonly IMessagePart[], start: number) => {
  const group: IActivityPart[] = [];
  let cursor = start;
  while (cursor < parts.length) {
    const next = parts[cursor];
    if (!next || !isActivityPart(next)) break;
    group.push(next);
    cursor += 1;
  }
  return { group, cursor };
};

const groupRenderItems = (parts: readonly IMessagePart[]): IRenderItem[] => {
  const items: IRenderItem[] = [];
  let index = 0;
  while (index < parts.length) {
    const part = parts[index];
    if (!part) {
      index += 1;
      continue;
    }
    if (isActivityPart(part)) {
      const { group, cursor } = collectActivity(parts, index);
      if (group.length > 1) {
        items.push({ kind: "activity", parts: group, index });
      } else {
        items.push({ kind: "part", part, index });
      }
      index = cursor;
      continue;
    }
    items.push({ kind: "part", part, index });
    index += 1;
  }
  return items;
};
export function MessageParts({
  parts,
  className = "",
}: {
  parts: readonly IMessagePart[];
  className?: string;
}) {
  const fallback = weatherFallback(parts);
  const items = groupRenderItems(parts);
  const sources = React.useMemo(() => collectMessageSources(parts), [parts]);
  const sourceMap = React.useMemo(() => sourcesByUrl(sources), [sources]);
  return (
    <div className={`shell-message-parts ${className}`.trim()}>
      {items.map(item => (
        <React.Fragment key={`${item.kind}-${item.index}`}>
          {fallback?.index === item.index ? (
            <WidgetView widget={fallback.widget} />
          ) : null}
          {item.kind === "activity" ? (
            <ActivityGroup parts={item.parts} />
          ) : (
            <PartView part={item.part} sources={sourceMap} />
          )}
        </React.Fragment>
      ))}
      <MessageSources sources={sources} />
    </div>
  );
}
