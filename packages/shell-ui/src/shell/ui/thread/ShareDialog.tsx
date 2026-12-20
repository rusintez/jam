import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  IArtifactDetail,
  IArtifactVersion,
  IThreadSnapshot,
} from "@uikit/shell-api/contracts";
import {
  CheckIcon,
  DownloadIcon,
  Link2Icon,
  LoaderCircleIcon,
  Share2Icon,
} from "lucide-react";
import { copyText } from "../../engine/clipboard";
import { accountThreadPath } from "../../engine/routes";
import {
  artifactExportOptions,
  type ArtifactExportFormat,
} from "../../engine/share-artifact";
import { downloadArtifactExport } from "../../engine/share-artifact-export";

function ShareCard({
  icon,
  title,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="shell-share-card"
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
  badge,
  busy,
  disabled,
  onClick,
}: {
  kind: ArtifactExportFormat;
  label: string;
  badge: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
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
  onCopy,
}: {
  copied: boolean;
  onCopy: () => void;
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
      </div>
    </section>
  );
}

function ShareDownloadSection({
  detail,
  busy,
  error,
  onDownload,
}: {
  detail: IArtifactDetail;
  busy: ArtifactExportFormat | null;
  error: string;
  onDownload: (format: ArtifactExportFormat) => void;
}) {
  const options = artifactExportOptions(detail.artifact.kind);
  return (
    <section className="shell-share-section">
      <h2 className="shell-share-section-label">Download as</h2>
      <div className="shell-share-downloads">
        {options.map(option => (
          <ShareDownloadRow
            key={option.format}
            kind={option.format}
            label={option.label}
            badge={option.badge}
            busy={busy === option.format}
            disabled={busy !== null}
            onClick={() => onDownload(option.format)}
          />
        ))}
      </div>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

const useCopyArtifactLink = (snapshot: IThreadSnapshot, artifactId: string) => {
  const [copied, setCopied] = React.useState(false);
  const copyLink = () => {
    const origin = globalThis.location?.origin ?? "";
    const url = `${origin.replace(/\/+$/, "")}${accountThreadPath(
      snapshot.thread.workspaceId,
      snapshot.thread.id,
      { artifactId },
    )}`;
    void copyText(url).then(ok => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return { copied, copyLink };
};

const useArtifactExport = (
  detail: IArtifactDetail,
  version: IArtifactVersion | null,
) => {
  const [busy, setBusy] = React.useState<ArtifactExportFormat | null>(null);
  const [error, setError] = React.useState("");
  const run = (format: ArtifactExportFormat) => {
    if (busy) return;
    setBusy(format);
    setError("");
    void downloadArtifactExport({ detail, version, format })
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not export artifact",
        );
      })
      .finally(() => setBusy(null));
  };
  return { busy, error, run };
};

function ShareDialogBody({
  snapshot,
  detail,
  version,
}: {
  snapshot: IThreadSnapshot;
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
}) {
  const link = useCopyArtifactLink(snapshot, detail.artifact.id);
  const exporter = useArtifactExport(detail, version);
  return (
    <DialogContent
      showCloseButton={false}
      className="shell-dialog shell-share-dialog"
    >
      <DialogTitle className="sr-only">Share artifact</DialogTitle>
      <DialogDescription className="sr-only">
        Copy an artifact link or download the artifact.
      </DialogDescription>
      <ShareLinkSection copied={link.copied} onCopy={link.copyLink} />
      <ShareDownloadSection
        detail={detail}
        busy={exporter.busy}
        error={exporter.error}
        onDownload={exporter.run}
      />
    </DialogContent>
  );
}

export function ShareArtifactButton({
  snapshot,
  detail,
  version,
}: {
  snapshot: IThreadSnapshot;
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="shell-share-trigger"
        aria-label="Share artifact"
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
            snapshot={snapshot}
            detail={detail}
            version={version}
          />
        ) : null}
      </Dialog>
    </>
  );
}
