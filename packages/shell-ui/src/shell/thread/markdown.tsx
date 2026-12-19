import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ISource } from "@uikit/shell-api/contracts";
import { DownloadIcon, FileTextIcon, Maximize2Icon, XIcon } from "lucide-react";
import { OnStudioOpen } from "./StudioLink";
import { MarkdownBlocks } from "./markdown-blocks";

const safeFileName = (value: string) => {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned ? `${cleaned}.md` : "response.md";
};

export const markdownFileName = (markdown: string) => {
  const heading = /^\s*#\s+(.+)$/m.exec(markdown);
  return safeFileName(heading?.[1] ?? "response");
};

export const downloadMarkdown = (markdown: string, fileName?: string) => {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName || markdownFileName(markdown);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

export function MarkdownText({
  markdown,
  sources,
}: {
  markdown: string;
  sources?: ReadonlyMap<string, ISource>;
}) {
  return (
    <div className="shell-markdown">
      <MarkdownBlocks markdown={markdown} sources={sources} />
    </div>
  );
}

function MarkdownDialogHeader({
  name,
  markdown,
  onClose,
}: {
  name: string;
  markdown: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head shell-markdown-head">
      <div className="shell-markdown-head-title">
        <FileTextIcon size={16} aria-hidden="true" />
        <div>
          <DialogTitle className="shell-dialog-title">{name}</DialogTitle>
          <DialogDescription className="shell-dialog-description">
            Markdown preview
          </DialogDescription>
        </div>
      </div>
      <div className="shell-markdown-dialog-actions">
        <Button
          aria-label="Download markdown"
          title="Download .md"
          onClick={() => downloadMarkdown(markdown, name)}
        >
          <DownloadIcon size={14} />
        </Button>
        <Button
          className="shell-markdown-close"
          aria-label="Close markdown preview"
          title="Close"
          onClick={onClose}
        >
          <XIcon size={16} />
        </Button>
      </div>
    </header>
  );
}

export function MarkdownDialog({
  open,
  markdown,
  fileName,
  sources,
  onClose,
}: {
  open: boolean;
  markdown: string;
  fileName?: string;
  sources?: ReadonlyMap<string, ISource>;
  onClose: () => void;
}) {
  const name = fileName || markdownFileName(markdown);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-markdown-dialog"
      >
        <MarkdownDialogHeader
          name={name}
          markdown={markdown}
          onClose={onClose}
        />
        <div className="shell-markdown-dialog-body">
          <OnStudioOpen value={onClose}>
            <MarkdownText markdown={markdown} sources={sources} />
          </OnStudioOpen>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MarkdownDocument({
  markdown,
  sources,
}: {
  markdown: string;
  sources?: ReadonlyMap<string, ISource>;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="shell-markdown-document">
      <div className="shell-markdown-toolbar">
        <Button
          className="shell-markdown-action"
          aria-label="Open markdown in popup"
          title="Open in popup"
          onClick={() => setOpen(true)}
        >
          <Maximize2Icon size={13} aria-hidden="true" />
        </Button>
        <Button
          className="shell-markdown-action"
          aria-label="Download markdown"
          title="Download .md"
          onClick={() => downloadMarkdown(markdown)}
        >
          <DownloadIcon size={13} aria-hidden="true" />
        </Button>
      </div>
      <MarkdownText markdown={markdown} sources={sources} />
      {open ? (
        <MarkdownDialog
          open={open}
          markdown={markdown}
          sources={sources}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
