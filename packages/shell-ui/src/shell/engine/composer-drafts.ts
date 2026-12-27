export const COMPOSER_DRAFT_STORAGE_PREFIX = "shell-composer-draft:";
export const COMPOSER_DRAFT_LIMIT = 50;

export type IComposerDraftStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

type IComposerDraftRecord = {
  text: string;
  updatedAt: number;
};

const defaultStorage = (): IComposerDraftStorage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const composerDraftKey = (
  workspaceId: string,
  userId: string,
  threadId: string,
) => `${COMPOSER_DRAFT_STORAGE_PREFIX}${workspaceId}:${userId}:${threadId}`;

const parseComposerDraft = (raw: string): IComposerDraftRecord | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "text" in parsed &&
      typeof parsed.text === "string"
    ) {
      const updatedAt =
        "updatedAt" in parsed && typeof parsed.updatedAt === "number"
          ? parsed.updatedAt
          : 0;
      return { text: parsed.text, updatedAt };
    }
    return null;
  } catch {
    // Tolerate a plain-text draft written outside this module.
    return { text: raw, updatedAt: 0 };
  }
};

const updatedAtOf = (target: IComposerDraftStorage, key: string) => {
  try {
    const raw = target.getItem(key);
    return raw ? (parseComposerDraft(raw)?.updatedAt ?? 0) : 0;
  } catch {
    return 0;
  }
};

const draftKeys = (target: IComposerDraftStorage) => {
  const keys: string[] = [];
  for (let index = 0; index < target.length; index += 1) {
    const key = target.key(index);
    if (key?.startsWith(COMPOSER_DRAFT_STORAGE_PREFIX)) keys.push(key);
  }
  return keys;
};

/** Drop the oldest drafts so storage stays bounded. Never drops `keepKey`. */
export const pruneComposerDrafts = (
  keepKey: string | null,
  limit: number = COMPOSER_DRAFT_LIMIT,
  target: IComposerDraftStorage | null = defaultStorage(),
) => {
  if (!target) return;
  try {
    const others = draftKeys(target).filter(key => key !== keepKey);
    const allowed = Math.max(0, limit - (keepKey === null ? 0 : 1));
    if (others.length <= allowed) return;
    const oldestFirst = others
      .map(key => ({ key, updatedAt: updatedAtOf(target, key) }))
      .toSorted((left, right) => left.updatedAt - right.updatedAt);
    for (const entry of oldestFirst.slice(0, others.length - allowed)) {
      target.removeItem(entry.key);
    }
  } catch {
    // Storage unavailable or read-only; nothing to prune.
  }
};

export const readComposerDraft = (
  workspaceId: string,
  userId: string,
  threadId: string,
  target: IComposerDraftStorage | null = defaultStorage(),
) => {
  if (!target) return "";
  try {
    const raw = target.getItem(composerDraftKey(workspaceId, userId, threadId));
    return raw ? (parseComposerDraft(raw)?.text ?? "") : "";
  } catch {
    return "";
  }
};

/**
 * Persist the unsubmitted composer text for a thread. Empty or whitespace-only
 * text clears the draft. Storage failures never throw.
 */
export const writeComposerDraft = (
  workspaceId: string,
  userId: string,
  threadId: string,
  text: string,
  target: IComposerDraftStorage | null = defaultStorage(),
  now: number = Date.now(),
) => {
  if (!target) return;
  const key = composerDraftKey(workspaceId, userId, threadId);
  try {
    if (!text.trim()) {
      target.removeItem(key);
      return;
    }
    const value = JSON.stringify({ text, updatedAt: now });
    try {
      target.setItem(key, value);
    } catch {
      // Quota exceeded: free up older drafts and try once more.
      pruneComposerDrafts(key, 1, target);
      target.setItem(key, value);
    }
    pruneComposerDrafts(key, COMPOSER_DRAFT_LIMIT, target);
  } catch {
    // Storage unavailable or full; the in-memory composer value is unaffected.
  }
};
