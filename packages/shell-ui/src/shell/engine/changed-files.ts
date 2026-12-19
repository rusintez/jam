import type { IChangedFile, IThreadSnapshot } from "@uikit/shell-api/contracts";

export type IChangedFileGroup = {
  runId: string;
  files: IChangedFile[];
  lastAt: number;
};

export type IChangedFileNode = {
  path: string;
  name: string;
  kind: "file" | "directory";
  file?: IChangedFile;
  children: IChangedFileNode[];
};

export const changedFilesByRun = (
  snapshot: IThreadSnapshot,
): IChangedFileGroup[] => {
  const groups = new Map<
    string,
    { files: Map<string, IChangedFile>; lastAt: number }
  >();
  for (const message of snapshot.messages) {
    const runId = message.runId ?? "earlier";
    let group = groups.get(runId);
    if (!group) {
      group = { files: new Map(), lastAt: message.createdAt };
      groups.set(runId, group);
    }
    group.lastAt = Math.max(group.lastAt, message.createdAt);
    for (const part of message.parts) {
      if (part.type !== "tool" || !part.changedFiles) continue;
      for (const file of part.changedFiles) {
        group.files.set(file.path, file);
      }
    }
  }
  return [...groups.entries()]
    .filter(([, group]) => group.files.size > 0)
    .map(([runId, group]) => ({
      runId,
      files: [...group.files.values()],
      lastAt: group.lastAt,
    }))
    .toSorted((a, b) => b.lastAt - a.lastAt);
};

const ensureDirectory = (
  map: Map<string, IChangedFileNode>,
  path: string,
): IChangedFileNode => {
  const existing = map.get(path);
  if (existing) return existing;
  const parentPath = path.includes("/")
    ? path.slice(0, path.lastIndexOf("/"))
    : "";
  const parent = parentPath
    ? ensureDirectory(map, parentPath)
    : (map.get("") ?? null);
  const node: IChangedFileNode = {
    path,
    name: path.split("/").pop() ?? path,
    kind: "directory",
    children: [],
  };
  map.set(path, node);
  parent?.children.push(node);
  return node;
};

export const buildChangedFileTree = (
  files: readonly IChangedFile[],
): IChangedFileNode[] => {
  const root: IChangedFileNode = {
    path: "",
    name: "",
    kind: "directory",
    children: [],
  };
  const map = new Map<string, IChangedFileNode>([["", root]]);
  for (const file of files) {
    const parentPath = file.path.includes("/")
      ? file.path.slice(0, file.path.lastIndexOf("/"))
      : "";
    const parent = parentPath ? ensureDirectory(map, parentPath) : root;
    const node: IChangedFileNode = {
      path: file.path,
      name: file.path.split("/").pop() ?? file.path,
      kind: "file",
      file,
      children: [],
    };
    map.set(file.path, node);
    parent.children.push(node);
  }
  const sortNode = (node: IChangedFileNode) => {
    node.children.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const child of node.children) sortNode(child);
  };
  sortNode(root);
  return root.children;
};
