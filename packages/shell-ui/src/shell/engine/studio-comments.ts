import {
  AGENT_AUTHOR_NAME,
  type IArtifactAnchor,
  type IBoardCommentThread,
} from "@uikit/shell-api/contracts";

export type IStudioComment = {
  id: string;
  parentId: string | null;
  authorUserId: string;
  authorName: string;
  body: string;
  status: "open" | "resolved";
  createdAt: number;
  updatedAt: number;
  anchor?: { text?: string | null } | null;
};

export type ICommentThread<T extends IStudioComment = IStudioComment> = {
  root: T;
  replies: T[];
};

export type IPreviewMetrics = {
  scrollX: number;
  scrollY: number;
  scrollWidth: number;
  scrollHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  topInset: number;
};

export type IPoint = { x: number; y: number };
export type ISize = { width: number; height: number };
export type ICommentDraft = {
  anchor: IArtifactAnchor;
  viewport: IPoint;
  target: Promise<Pick<IArtifactAnchor, "text" | "selector">>;
};

export const STUDIO_AUTO_SEND_AGENT_KEY = "shell-studio-auto-send-breezy";

export const parseAutoSendAgentValue = (value: string | null | undefined) =>
  value !== "false" && value !== "0";

export const readAutoSendAgent = () => {
  try {
    return parseAutoSendAgentValue(
      globalThis.localStorage?.getItem(STUDIO_AUTO_SEND_AGENT_KEY),
    );
  } catch {
    return true;
  }
};

export const writeAutoSendAgent = (enabled: boolean) => {
  try {
    globalThis.localStorage?.setItem(
      STUDIO_AUTO_SEND_AGENT_KEY,
      enabled ? "true" : "false",
    );
  } catch {
    // Storage is optional in private or restricted contexts.
  }
};

export const EMPTY_PREVIEW_METRICS: IPreviewMetrics = {
  scrollX: 0,
  scrollY: 0,
  scrollWidth: 0,
  scrollHeight: 0,
  viewportWidth: 0,
  viewportHeight: 0,
  topInset: 0,
};

const METRIC_KEYS = [
  "scrollX",
  "scrollY",
  "scrollWidth",
  "scrollHeight",
  "viewportWidth",
  "viewportHeight",
] as const;

const nonNegative = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;

const hasDocumentMetrics = (
  metrics: IPreviewMetrics | null,
): metrics is IPreviewMetrics =>
  Boolean(
    metrics &&
    metrics.scrollWidth &&
    metrics.scrollHeight &&
    metrics.viewportWidth &&
    metrics.viewportHeight,
  );

const parseTopInset = (value: unknown, height: number) => {
  const inset = nonNegative(value);
  return inset !== null && inset <= height / 2 ? inset : 0;
};

export const parsePreviewMetrics = (value: unknown): IPreviewMetrics | null => {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (data.type !== "shell-preview:metrics") return null;
  const metrics = { ...EMPTY_PREVIEW_METRICS };
  for (const key of METRIC_KEYS) {
    const number = nonNegative(data[key]);
    if (number === null) return null;
    metrics[key] = number;
  }
  if (!metrics.viewportWidth || !metrics.viewportHeight) return null;
  metrics.topInset = parseTopInset(data.topInset, metrics.viewportHeight);
  return metrics;
};

export const clampPercent = (value: number) =>
  Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

export const relativeCommentTime = (
  timestamp: number,
  now: number = Date.now(),
) => {
  const diff = Math.max(0, now - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "now";
  if (diff < hour) return `${Math.floor(diff / minute)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  if (diff < 30 * day) return `${Math.floor(diff / day)}d`;
  if (diff < 365 * day) return `${Math.floor(diff / (30 * day))}mo`;
  return `${Math.floor(diff / (365 * day))}y`;
};

export const commentWorkingStep = (
  comment: Pick<IStudioComment, "authorUserId" | "body">,
): string | null => {
  if (!comment.authorUserId.startsWith("agent-")) return null;
  if (
    comment.body === "Working on this…" ||
    comment.body === "Working on this..."
  ) {
    return "";
  }
  const prefix = "Working on this — ";
  if (!comment.body.startsWith(prefix)) return null;
  return comment.body.slice(prefix.length).replace(/…$/, "").trim();
};

export const commentIsAgent = (comment: IStudioComment) =>
  comment.authorUserId.startsWith("agent-");

export const commentAuthorName = (comment: IStudioComment) =>
  commentIsAgent(comment) ? AGENT_AUTHOR_NAME : comment.authorName;

export const groupCommentThreads = <T extends IStudioComment>(
  comments: readonly T[],
): ICommentThread<T>[] => {
  const ids = new Set(comments.map(comment => comment.id));
  const byParent = new Map<string, T[]>();
  const roots: T[] = [];
  for (const comment of comments) {
    const hasParent =
      Boolean(comment.parentId) &&
      ids.has(comment.parentId ?? "") &&
      comment.parentId !== comment.id;
    if (!hasParent) {
      roots.push(comment);
      continue;
    }
    const parentId = comment.parentId ?? "";
    byParent.set(parentId, [...(byParent.get(parentId) ?? []), comment]);
  }
  const repliesOf = (id: string): T[] =>
    (byParent.get(id) ?? []).flatMap(reply => [reply, ...repliesOf(reply.id)]);
  return roots.map(root => ({ root, replies: repliesOf(root.id) }));
};

const boardAuthorName = (author: { name?: string | null; email: string }) =>
  author.name?.trim() || author.email || "Teammate";

const boardThreadComment = (
  thread: IBoardCommentThread,
  message: IBoardCommentThread["messages"][number],
  parentId: string | null,
): IStudioComment => ({
  id: message.id,
  parentId,
  authorUserId: message.author.id,
  authorName: boardAuthorName(message.author),
  body: message.body,
  status: thread.resolvedAt ? "resolved" : "open",
  createdAt: message.createdAt,
  updatedAt: message.createdAt,
  anchor: {},
});

export const boardThreadsToStudioComments = (
  threads: readonly IBoardCommentThread[],
): IStudioComment[] =>
  threads.flatMap(thread => {
    const [root, ...replies] = thread.messages;
    if (!root) return [];
    return [
      {
        ...boardThreadComment(thread, root, null),
        id: thread.id,
        updatedAt: thread.updatedAt,
      },
      ...replies.map(reply => boardThreadComment(thread, reply, thread.id)),
    ];
  });

export const anchorFromViewportPoint = (
  point: IPoint,
  metrics: IPreviewMetrics,
): IArtifactAnchor => {
  const x = clampPercent(point.x);
  const y = clampPercent(point.y);
  if (!hasDocumentMetrics(metrics)) {
    return { x, y, space: "viewport" };
  }
  const contentX = (x / 100) * metrics.viewportWidth + metrics.scrollX;
  const contentY = (y / 100) * metrics.viewportHeight + metrics.scrollY;
  return {
    x: clampPercent((contentX / metrics.scrollWidth) * 100),
    y: clampPercent((contentY / metrics.scrollHeight) * 100),
    space: "document",
  };
};

export const commentPinPosition = (
  anchor: IArtifactAnchor,
  metrics: IPreviewMetrics | null,
): { left: number; top: number } | null => {
  if (anchor.x === undefined || anchor.y === undefined) return null;
  if (anchor.space !== "document" || !hasDocumentMetrics(metrics)) {
    return { left: anchor.x, top: anchor.y };
  }
  const contentX = (anchor.x / 100) * metrics.scrollWidth;
  const contentY = (anchor.y / 100) * metrics.scrollHeight;
  return {
    left: ((contentX - metrics.scrollX) / metrics.viewportWidth) * 100,
    top: ((contentY - metrics.scrollY) / metrics.viewportHeight) * 100,
  };
};

// Leave the whole pin, including the larger touch target, below a pinned bar.
const PIN_HIT_RADIUS = 20;

const minPinTop = (metrics: IPreviewMetrics | null) =>
  metrics?.topInset
    ? ((metrics.topInset + PIN_HIT_RADIUS) / metrics.viewportHeight) * 100
    : 0;

export const visibleCommentPin = (
  anchor: IArtifactAnchor,
  metrics: IPreviewMetrics | null,
) => {
  const pin = commentPinPosition(anchor, metrics);
  if (
    !pin ||
    pin.left < 0 ||
    pin.left > 100 ||
    pin.top < minPinTop(metrics) ||
    pin.top > 100
  ) {
    return null;
  }
  return pin;
};

export const commentPopoverPlacement = ({
  point,
  stage,
  popover,
  gap = 10,
  margin = 8,
  topInset = 0,
}: {
  point: IPoint;
  stage: ISize;
  popover: ISize;
  gap?: number;
  margin?: number;
  topInset?: number;
}) => {
  const maxLeft = Math.max(margin, stage.width - popover.width - margin);
  const minTop = margin + topInset;
  const maxTop = Math.max(minTop, stage.height - popover.height - margin);
  const right = point.x + gap + popover.width <= stage.width - margin;
  const below = point.y + gap + popover.height <= stage.height - margin;
  const left = right ? point.x + gap : point.x - gap - popover.width;
  const top = below ? point.y + gap : point.y - gap - popover.height;
  return {
    left: Math.min(maxLeft, Math.max(margin, left)),
    top: Math.min(maxTop, Math.max(minTop, top)),
  };
};
