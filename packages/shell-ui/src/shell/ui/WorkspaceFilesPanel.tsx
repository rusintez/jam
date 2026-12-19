import * as React from "react";
import { Button } from "@/components/ui/button";
import type {
  IWorkspaceFileEntry,
  IWorkspaceFiles,
} from "@uikit/shell-api/contracts";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  RefreshCwIcon,
} from "lucide-react";

type ITreeNode = {
  path: string;
  name: string;
  kind: "file" | "directory";
  size?: number;
  children: ITreeNode[];
};

const sortNodes = (nodes: ITreeNode[]) =>
  nodes.toSorted((a, b) => {
    if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

const ensureDir = (map: Map<string, ITreeNode>, path: string): ITreeNode => {
  const existing = map.get(path);
  if (existing) return existing;
  const parentPath = path.includes("/")
    ? path.slice(0, path.lastIndexOf("/"))
    : "";
  const parent = parentPath ? ensureDir(map, parentPath) : null;
  const node: ITreeNode = {
    path,
    name: path.split("/").pop() ?? path,
    kind: "directory",
    children: [],
  };
  map.set(path, node);
  if (parent) parent.children.push(node);
  return node;
};

const buildTree = (entries: readonly IWorkspaceFileEntry[]) => {
  const root: ITreeNode = {
    path: "",
    name: "",
    kind: "directory",
    children: [],
  };
  const map = new Map<string, ITreeNode>([["", root]]);
  for (const entry of entries) {
    if (entry.kind === "directory") {
      ensureDir(map, entry.path);
      continue;
    }
    const parentPath = entry.path.includes("/")
      ? entry.path.slice(0, entry.path.lastIndexOf("/"))
      : "";
    const parent = parentPath ? ensureDir(map, parentPath) : root;
    const node: ITreeNode = {
      path: entry.path,
      name: entry.name,
      kind: "file",
      size: entry.size,
      children: [],
    };
    map.set(entry.path, node);
    parent.children.push(node);
  }
  const sortRecursive = (node: ITreeNode) => {
    node.children = sortNodes(node.children);
    for (const child of node.children) {
      if (child.kind === "directory") sortRecursive(child);
    }
  };
  sortRecursive(root);
  return root.children;
};

const formatSize = (size?: number) => {
  if (size === undefined) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

function TreeNodeChildren({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: ITreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  if (node.kind !== "directory" || !expanded.has(node.path)) return null;
  return (
    <ul className="shell-file-children">
      {node.children.map(child => (
        <TreeNodeRow
          key={child.path}
          node={child}
          depth={depth + 1}
          expanded={expanded}
          onToggle={onToggle}
        />
      ))}
    </ul>
  );
}

function TreeNodeRow({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: ITreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  const isDir = node.kind === "directory";
  const open = expanded.has(node.path);
  return (
    <li>
      <button
        type="button"
        className="shell-file-row"
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        disabled={!isDir}
        onClick={() => isDir && onToggle(node.path)}
      >
        <span className="shell-file-chevron" aria-hidden="true">
          {isDir ? (
            open ? (
              <ChevronDownIcon size={13} />
            ) : (
              <ChevronRightIcon size={13} />
            )
          ) : null}
        </span>
        <span className="shell-file-icon" aria-hidden="true">
          {isDir ? <FolderIcon size={14} /> : <FileIcon size={14} />}
        </span>
        <span className="shell-file-name">{node.name}</span>
        {!isDir ? (
          <span className="shell-file-size">{formatSize(node.size)}</span>
        ) : null}
      </button>
      <TreeNodeChildren
        node={node}
        depth={depth}
        expanded={expanded}
        onToggle={onToggle}
      />
    </li>
  );
}

function FileTree({ entries }: { entries: readonly IWorkspaceFileEntry[] }) {
  const tree = React.useMemo(() => buildTree(entries), [entries]);
  const [expanded, setExpanded] = React.useState<Set<string>>(
    () => new Set<string>(),
  );
  const toggle = (path: string) => {
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };
  if (tree.length === 0) {
    return (
      <p className="shell-library-empty">No files under /workspace yet.</p>
    );
  }
  return (
    <ul className="shell-file-tree">
      {tree.map(node => (
        <TreeNodeRow
          key={node.path}
          node={node}
          depth={0}
          expanded={expanded}
          onToggle={toggle}
        />
      ))}
    </ul>
  );
}

export function WorkspaceFilesPanel({
  files,
  loading,
  onRefresh,
}: {
  files: IWorkspaceFiles | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="shell-workspace-panel shell-files-panel">
      <div className="shell-workspace-panel-head">
        <h2>
          Files <code>/workspace</code>
        </h2>
        <Button
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh files"
          title="Refresh files"
        >
          <RefreshCwIcon size={14} aria-hidden="true" />
        </Button>
      </div>
      {loading && !files ? (
        <div className="shell-workspace-loading">
          <span className="shell-spinner" aria-hidden="true" />
          Loading files…
        </div>
      ) : files ? (
        <div className="shell-file-tree-scroll">
          <FileTree entries={files.entries} />
          {files.truncated ? (
            <p className="shell-library-empty">
              Showing the first 2,000 entries.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
