import * as React from "react";
import type {
  IChangedFile,
  IWorkspaceFileContent,
} from "@uikit/shell-api/contracts";
import type { StateOf } from "@ui-sdk/core";
import {
  FileTree,
  FileTreeActions,
  FileTreeFile,
  FileTreeFolder,
  FileTreeIcon,
  FileTreeName,
} from "@/components/ai-elements/file-tree";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileCodeIcon,
  FileTextIcon,
} from "lucide-react";
import { shell } from "../../shell";
import {
  buildChangedFileTree,
  changedFilesByRun,
  type IChangedFileGroup,
  type IChangedFileNode,
} from "../../engine/changed-files";
import type { IShellTransport } from "../../transport/types";
import { copyText } from "../../engine/clipboard";

type ShellState = StateOf<typeof shell, "root">;

type IPreviewState = {
  file: IChangedFile;
  result?: IWorkspaceFileContent;
  error: string;
  loading: boolean;
};

const changeLabel = (change: IChangedFile["change"]) =>
  change === "created" ? "A" : change === "deleted" ? "D" : "M";

const directoryPaths = (nodes: readonly IChangedFileNode[]) => {
  const paths = new Set<string>();
  const visit = (node: IChangedFileNode) => {
    if (node.kind === "directory") paths.add(node.path);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return paths;
};

const downloadText = (name: string, content: string) => {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

function FilePreviewActions({
  name,
  result,
}: {
  name: string;
  result?: IWorkspaceFileContent;
}) {
  return (
    <div className="shell-file-preview-actions">
      <Button
        aria-label="Copy file contents"
        title="Copy contents"
        disabled={!result}
        onClick={() => result && void copyText(result.content)}
      >
        <CopyIcon size={14} aria-hidden="true" />
      </Button>
      <Button
        aria-label="Download file"
        title="Download"
        disabled={!result}
        onClick={() => result && downloadText(name, result.content)}
      >
        <DownloadIcon size={14} aria-hidden="true" />
      </Button>
    </div>
  );
}

function FilePreviewBody({
  loading,
  error,
  result,
}: {
  loading: boolean;
  error: string;
  result?: IWorkspaceFileContent;
}) {
  if (loading) {
    return (
      <div className="shell-workspace-loading">
        <span className="shell-spinner" aria-hidden="true" />
        Loading file…
      </div>
    );
  }
  if (error) {
    return (
      <p className="shell-form-error" role="alert">
        {error}
      </p>
    );
  }
  return result ? (
    <pre className="shell-file-preview-content">{result.content}</pre>
  ) : null;
}

function PreviewDialog({
  preview,
  onClose,
}: {
  preview: IPreviewState;
  onClose: () => void;
}) {
  const name = preview.file.path.split("/").pop() ?? preview.file.path;
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent
        className="shell-dialog shell-file-preview-dialog"
        showCloseButton
      >
        <div className="shell-dialog-head shell-file-preview-head">
          <div>
            <DialogTitle className="shell-dialog-title">{name}</DialogTitle>
            <DialogDescription className="shell-dialog-description">
              {preview.file.path}
              {preview.result?.truncated ? " · preview truncated" : ""}
            </DialogDescription>
          </div>
          <FilePreviewActions name={name} result={preview.result} />
        </div>
        <FilePreviewBody
          loading={preview.loading}
          error={preview.error}
          result={preview.result}
        />
      </DialogContent>
    </Dialog>
  );
}

function ChangedFileActions({
  file,
  onPreview,
  onDownload,
}: {
  file: IChangedFile;
  onPreview: (file: IChangedFile) => void;
  onDownload: (file: IChangedFile) => void;
}) {
  return (
    <FileTreeActions>
      <Button
        className="shell-changed-file-action"
        aria-label={`Preview ${file.path}`}
        title="Preview"
        onClick={() => onPreview(file)}
      >
        <EyeIcon size={13} aria-hidden="true" />
      </Button>
      <Button
        className="shell-changed-file-action"
        aria-label={`Download ${file.path}`}
        title="Download"
        onClick={() => onDownload(file)}
      >
        <DownloadIcon size={13} aria-hidden="true" />
      </Button>
    </FileTreeActions>
  );
}

function ChangedFileLeaf({
  node,
  file,
  canRead,
  onPreview,
  onDownload,
}: {
  node: IChangedFileNode;
  file: IChangedFile;
  canRead: boolean;
  onPreview: (file: IChangedFile) => void;
  onDownload: (file: IChangedFile) => void;
}) {
  const deleted = file.change === "deleted";
  return (
    <FileTreeFile
      path={file.path}
      name={node.name}
      icon={<FileTextIcon size={14} aria-hidden="true" />}
    >
      <span className="ai-file-tree-spacer" />
      <FileTreeIcon>
        <FileCodeIcon size={14} aria-hidden="true" />
      </FileTreeIcon>
      <FileTreeName>{node.name}</FileTreeName>
      <Badge
        className="shell-changed-file-badge"
        variant={deleted ? "destructive" : "secondary"}
      >
        {changeLabel(file.change)}
      </Badge>
      {canRead && !deleted ? (
        <ChangedFileActions
          file={file}
          onPreview={onPreview}
          onDownload={onDownload}
        />
      ) : null}
    </FileTreeFile>
  );
}

function ChangedFileNode({
  node,
  canRead,
  onPreview,
  onDownload,
}: {
  node: IChangedFileNode;
  canRead: boolean;
  onPreview: (file: IChangedFile) => void;
  onDownload: (file: IChangedFile) => void;
}) {
  if (node.kind === "directory") {
    return (
      <FileTreeFolder path={node.path} name={node.name}>
        {node.children.map(child => (
          <ChangedFileNode
            key={child.path}
            node={child}
            canRead={canRead}
            onPreview={onPreview}
            onDownload={onDownload}
          />
        ))}
      </FileTreeFolder>
    );
  }
  return node.file ? (
    <ChangedFileLeaf
      node={node}
      file={node.file}
      canRead={canRead}
      onPreview={onPreview}
      onDownload={onDownload}
    />
  ) : null;
}

function ChangedRunTree({
  group,
  label,
  canRead,
  onPreview,
  onDownload,
}: {
  group: IChangedFileGroup;
  label: string;
  canRead: boolean;
  onPreview: (file: IChangedFile) => void;
  onDownload: (file: IChangedFile) => void;
}) {
  const nodes = React.useMemo(
    () => buildChangedFileTree(group.files),
    [group.files],
  );
  const expanded = React.useMemo(() => directoryPaths(nodes), [nodes]);
  return (
    <div className="shell-changes-run">
      <span className="shell-changes-run-label">{label}</span>
      <FileTree defaultExpanded={expanded}>
        {nodes.map(node => (
          <ChangedFileNode
            key={node.path}
            node={node}
            canRead={canRead}
            onPreview={onPreview}
            onDownload={onDownload}
          />
        ))}
      </FileTree>
    </div>
  );
}

function useChangedFileReader(state: ShellState, transport: IShellTransport) {
  const workspaceId =
    state.snapshot?.thread.workspaceId ?? state.home?.workspace.id ?? "";
  return React.useCallback(
    (file: IChangedFile) => {
      if (!file.sandboxId || !transport.readWorkspaceFile) {
        return Promise.reject(
          new Error("File preview is unavailable for this sandbox"),
        );
      }
      return transport.readWorkspaceFile(
        workspaceId,
        file.sandboxId,
        file.path,
      );
    },
    [transport, workspaceId],
  );
}

function useFilePreview(
  readFile: (file: IChangedFile) => Promise<IWorkspaceFileContent>,
) {
  const [preview, setPreview] = React.useState<IPreviewState | null>(null);
  const openPreview = (file: IChangedFile) => {
    setPreview({ file, error: "", loading: true });
    void readFile(file)
      .then(result => {
        setPreview(current =>
          current?.file.path === file.path
            ? { ...current, result, loading: false }
            : current,
        );
      })
      .catch(cause => {
        setPreview(current =>
          current?.file.path === file.path
            ? {
                ...current,
                loading: false,
                error:
                  cause instanceof Error
                    ? cause.message
                    : "Could not load file",
              }
            : current,
        );
      });
  };
  return { preview, openPreview, closePreview: () => setPreview(null) };
}

function useFileDownload(
  readFile: (file: IChangedFile) => Promise<IWorkspaceFileContent>,
) {
  const [error, setError] = React.useState("");
  const downloadFile = (file: IChangedFile) => {
    setError("");
    void readFile(file)
      .then(result => {
        downloadText(file.path.split("/").pop() ?? "file.txt", result.content);
      })
      .catch(cause => {
        setError(cause instanceof Error ? cause.message : "Download failed");
      });
  };
  return { error, downloadFile };
}

function ChangedFilesList({
  groups,
  canRead,
  onPreview,
  onDownload,
}: {
  groups: readonly IChangedFileGroup[];
  canRead: boolean;
  onPreview: (file: IChangedFile) => void;
  onDownload: (file: IChangedFile) => void;
}) {
  return (
    <>
      {groups.slice(0, 5).map((group, index) => (
        <ChangedRunTree
          key={group.runId}
          group={group}
          label={index === 0 ? "Latest run" : "Earlier run"}
          canRead={canRead}
          onPreview={onPreview}
          onDownload={onDownload}
        />
      ))}
    </>
  );
}

export function ContextChangedFiles({
  state,
  transport,
  canRead,
}: {
  state: ShellState;
  transport: IShellTransport;
  canRead: boolean;
}) {
  const snapshot = state.snapshot;
  const groups = React.useMemo(
    () => (snapshot ? changedFilesByRun(snapshot) : []),
    [snapshot],
  );
  const readFile = useChangedFileReader(state, transport);
  const { preview, openPreview, closePreview } = useFilePreview(readFile);
  const { error, downloadFile } = useFileDownload(readFile);
  if (!snapshot || groups.length === 0) return null;
  const total = groups.reduce((sum, group) => sum + group.files.length, 0);
  return (
    <section className="shell-context-section shell-context-changes">
      <div className="shell-context-section-head">
        <h3>Changed files</h3>
        <span>{total}</span>
      </div>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <ChangedFilesList
        groups={groups}
        canRead={canRead}
        onPreview={openPreview}
        onDownload={downloadFile}
      />
      {preview ? (
        <PreviewDialog preview={preview} onClose={closePreview} />
      ) : null}
    </section>
  );
}
