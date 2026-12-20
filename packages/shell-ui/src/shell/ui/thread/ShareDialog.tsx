import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  IThreadMessage,
  IThreadSnapshot,
} from "@uikit/shell-api/contracts";
import {
  CheckIcon,
  DownloadIcon,
  Link2Icon,
  LoaderCircleIcon,
  Share2Icon,
  UsersIcon,
} from "lucide-react";
import { shell } from "../../shell";
import { copyText } from "../../engine/clipboard";
import { mergeThreadMessages } from "../../engine/timeline";
import {
  buildThreadExportDocument,
  downloadBlob,
  threadExportFileName,
  threadExportMarkdown,
  threadExportWordHtml,
  type IThreadExportDocument,
} from "../../engine/share-export";
import { threadExportPdf } from "../../engine/share-pdf";
import { accountThreadPath, threadPermalink } from "../../engine/routes";
import {
  canInviteToThreadUi,
  capabilitiesForAccount,
} from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const MAX_EXPORT_PAGES = 80;

const fetchOlderMessagePage = async (
  threadId: string,
  transport: IShellTransport | undefined,
  before: number | null,
) => {
  const fetchPage = transport?.getThreadMessages;
  if (!fetchPage || before === null) return null;
  return fetchPage.call(transport, threadId, { before, limit: 100 });
};

const loadExportMessages = async (
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
): Promise<IThreadMessage[]> => {
  let messages = snapshot.messages;
  let before = snapshot.messagePage?.nextBefore ?? null;
  for (let page = 0; page < MAX_EXPORT_PAGES && before !== null; page += 1) {
    const next = await fetchOlderMessagePage(
      snapshot.thread.id,
      transport,
      before,
    );
    if (!next) break;
    messages = mergeThreadMessages(next.messages, messages);
    const advanced = next.messages.length > 0 && next.nextBefore !== before;
    before = next.nextBefore;
    if (!advanced) break;
  }
  return messages;
};

const exportDocumentFor = async (
  state: ShellState,
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
): Promise<IThreadExportDocument> => {
  const thread = snapshot.thread;
  const projectName = thread.projectId
    ? (state.home?.projects.find(project => project.id === thread.projectId)
        ?.name ?? null)
    : null;
  return buildThreadExportDocument({
    thread,
    messages: await loadExportMessages(snapshot, transport),
    workspaceName: state.home?.workspace.name ?? "Workspace",
    projectName,
    exportedAt: Date.now(),
  });
};

const exportBlob = (
  format: "word" | "pdf" | "markdown",
  document: IThreadExportDocument,
) => {
  if (format === "markdown") {
    return new Blob([threadExportMarkdown(document)], {
      type: "text/markdown;charset=utf-8",
    });
  }
  if (format === "word") {
    return new Blob([threadExportWordHtml(document)], {
      type: "application/msword;charset=utf-8",
    });
  }
  const bytes = threadExportPdf(document);
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new Blob([buffer], { type: "application/pdf" });
};

const saveExport = async (input: {
  format: "word" | "pdf" | "markdown";
  state: ShellState;
  snapshot: IThreadSnapshot;
  transport: IShellTransport | undefined;
}) => {
  const document = await exportDocumentFor(
    input.state,
    input.snapshot,
    input.transport,
  );
  const extension =
    input.format === "markdown"
      ? "md"
      : input.format === "word"
        ? "doc"
        : "pdf";
  downloadBlob(
    threadExportFileName(document, extension),
    exportBlob(input.format, document),
  );
};

const useThreadExport = (
  state: ShellState,
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
) => {
  const [busy, setBusy] = React.useState<"word" | "pdf" | "markdown" | null>(
    null,
  );
  const [error, setError] = React.useState("");
  const run = (format: "word" | "pdf" | "markdown") => {
    if (busy) return;
    setBusy(format);
    setError("");
    void saveExport({ format, state, snapshot, transport })
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not export thread",
        );
      })
      .finally(() => setBusy(null));
  };
  return { busy, error, run };
};

function ShareCard({
  icon,
  title,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="shell-share-card"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="shell-share-card-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="shell-share-card-title">{title}</span>
    </Button>
  );
}

function ShareDownloadRow({
  kind,
  label,
  busy,
  disabled,
  onClick,
}: {
  kind: "word" | "pdf" | "markdown";
  label: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const badge = kind === "word" ? "W" : kind === "pdf" ? "PDF" : "MD";
  return (
    <Button
      type="button"
      variant="ghost"
      className="shell-share-download-row"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="shell-share-download-main">
        <span
          className="shell-share-file-badge"
          data-kind={kind}
          aria-hidden="true"
        >
          {badge}
        </span>
        <span>{label}</span>
      </span>
      {busy ? (
        <LoaderCircleIcon
          className="shell-share-spinner"
          size={16}
          aria-hidden="true"
        />
      ) : (
        <DownloadIcon size={16} aria-hidden="true" />
      )}
    </Button>
  );
}

function ShareLinkSection({
  copied,
  canInvite,
  onCopy,
  onInvite,
}: {
  copied: boolean;
  canInvite: boolean;
  onCopy: () => void;
  onInvite: () => void;
}) {
  return (
    <section className="shell-share-section">
      <h2 className="shell-share-section-label">Send a link</h2>
      <div className="shell-share-cards">
        <ShareCard
          icon={copied ? <CheckIcon size={18} /> : <Link2Icon size={18} />}
          title={copied ? "Link copied" : "Copy link"}
          onClick={onCopy}
        />
        <ShareCard
          icon={<UsersIcon size={18} />}
          title="Invite people"
          disabled={!canInvite}
          onClick={onInvite}
        />
      </div>
    </section>
  );
}

function ShareDownloadSection({
  busy,
  error,
  onDownload,
}: {
  busy: "word" | "pdf" | "markdown" | null;
  error: string;
  onDownload: (format: "word" | "pdf" | "markdown") => void;
}) {
  return (
    <section className="shell-share-section">
      <h2 className="shell-share-section-label">Download as</h2>
      <div className="shell-share-downloads">
        <ShareDownloadRow
          kind="word"
          label="Word"
          busy={busy === "word"}
          disabled={busy !== null}
          onClick={() => onDownload("word")}
        />
        <ShareDownloadRow
          kind="pdf"
          label="PDF"
          busy={busy === "pdf"}
          disabled={busy !== null}
          onClick={() => onDownload("pdf")}
        />
        <ShareDownloadRow
          kind="markdown"
          label="Markdown"
          busy={busy === "markdown"}
          disabled={busy !== null}
          onClick={() => onDownload("markdown")}
        />
      </div>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

const useShareLinkActions = (
  state: ShellState,
  api: ShellApi,
  snapshot: IThreadSnapshot,
  artifactId: string | undefined,
  onClose: () => void,
) => {
  const [copied, setCopied] = React.useState(false);
  const canInvite = canInviteToThreadUi(
    snapshot.thread,
    capabilitiesForAccount(state.me, state.home),
  );
  const copyLink = () => {
    const origin = globalThis.location?.origin ?? "";
    const url = artifactId
      ? `${origin.replace(/\/+$/, "")}${accountThreadPath(
          snapshot.thread.workspaceId,
          snapshot.thread.id,
          { artifactId },
        )}`
      : threadPermalink(
          origin,
          snapshot.thread.workspaceId,
          snapshot.thread.id,
        );
    void copyText(url).then(ok => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  const openInvite = () => {
    onClose();
    api.openInvite();
  };
  return { copied, canInvite, copyLink, openInvite };
};

function ShareDialogBody({
  state,
  api,
  transport,
  snapshot,
  artifactId,
  onClose,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  snapshot: IThreadSnapshot;
  artifactId?: string;
  onClose: () => void;
}) {
  const link = useShareLinkActions(state, api, snapshot, artifactId, onClose);
  const exporter = useThreadExport(state, snapshot, transport);
  return (
    <DialogContent
      showCloseButton={false}
      className="shell-dialog shell-share-dialog"
    >
      <DialogTitle className="sr-only">
        {artifactId ? "Share artifact" : "Share thread"}
      </DialogTitle>
      <DialogDescription className="sr-only">
        Copy a link, invite people, or download the thread.
      </DialogDescription>
      <ShareLinkSection
        copied={link.copied}
        canInvite={link.canInvite}
        onCopy={link.copyLink}
        onInvite={link.openInvite}
      />
      <ShareDownloadSection
        busy={exporter.busy}
        error={exporter.error}
        onDownload={exporter.run}
      />
    </DialogContent>
  );
}

export function ShareThreadButton({
  state,
  api,
  transport,
  artifactId,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  artifactId?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="shell-share-trigger"
        aria-label={artifactId ? "Share artifact" : "Share thread"}
        title="Share"
        onClick={() => setOpen(true)}
      >
        <Share2Icon size={14} aria-hidden="true" />
        <span className="shell-share-label">Share</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={next => {
          if (!next) setOpen(false);
        }}
      >
        {open ? (
          <ShareDialogBody
            state={state}
            api={api}
            transport={transport}
            snapshot={snapshot}
            artifactId={artifactId}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Dialog>
    </>
  );
}
