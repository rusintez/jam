import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  anchorFromViewportPoint,
  boardThreadsToStudioComments,
  clampPercent,
  commentAuthorName,
  commentIsAgent,
  commentPinPosition,
  commentPopoverPlacement,
  commentWorkingStep,
  EMPTY_PREVIEW_METRICS,
  groupCommentThreads,
  parseAutoSendAgentValue,
  parsePreviewMetrics,
  relativeCommentTime,
  visibleCommentPin,
  type IPreviewMetrics,
} from "../src/shell/engine/studio-comments";

const boardThread = (
  id: string,
  messages: Array<{
    id: string;
    body: string;
    createdAt: number;
    author: { id: string; email: string; name: string | null };
  }>,
  patch: Record<string, unknown> = {},
) => ({
  id,
  x: 1,
  y: 2,
  createdAt: 1,
  updatedAt: 3,
  createdBy: "u1",
  resolvedAt: null,
  objectId: null,
  offsetX: null,
  offsetY: null,
  unread: false,
  messages,
  ...patch,
});

const metrics = (patch: Partial<IPreviewMetrics> = {}): IPreviewMetrics => ({
  ...EMPTY_PREVIEW_METRICS,
  scrollWidth: 1000,
  scrollHeight: 2000,
  viewportWidth: 500,
  viewportHeight: 400,
  ...patch,
});

const message = (patch: Record<string, unknown> = {}) => ({
  type: "shell-preview:metrics",
  scrollX: 10,
  scrollY: 20,
  scrollWidth: 1000,
  scrollHeight: 2000,
  viewportWidth: 500,
  viewportHeight: 400,
  ...patch,
});

describe("preview metric validation", () => {
  it("rejects malformed messages", () => {
    assert.equal(parsePreviewMetrics(null), null);
    assert.equal(parsePreviewMetrics("x"), null);
    assert.equal(parsePreviewMetrics({ type: "other" }), null);
    assert.equal(parsePreviewMetrics(message({ viewportWidth: 0 })), null);
    assert.equal(parsePreviewMetrics(message({ scrollWidth: -1 })), null);
  });

  it("accepts valid bridge metrics", () => {
    const parsed = parsePreviewMetrics(message());
    assert.deepEqual(parsed, metrics({ scrollX: 10, scrollY: 20 }));
    assert.equal(parsePreviewMetrics(message({ scrollX: "1" })), null);
  });

  it("ignores invalid header heights without losing scroll measurements", () => {
    assert.equal(parsePreviewMetrics(message({ topInset: 70 }))?.topInset, 70);
    for (const topInset of [undefined, -5, 300, Infinity, "70"]) {
      assert.equal(parsePreviewMetrics(message({ topInset }))?.topInset, 0);
    }
  });
});

describe("comment anchors", () => {
  it("clamps and converts viewport clicks to document anchors", () => {
    assert.equal(clampPercent(-5), 0);
    assert.equal(clampPercent(105), 100);
    assert.equal(clampPercent(12.345), 12.3);
    const anchor = anchorFromViewportPoint(
      { x: 50, y: 25 },
      metrics({ scrollX: 100, scrollY: 400 }),
    );
    assert.deepEqual(anchor, { x: 35, y: 25, space: "document" });
    assert.deepEqual(
      anchorFromViewportPoint({ x: 50, y: 50 }, EMPTY_PREVIEW_METRICS),
      { x: 50, y: 50, space: "viewport" },
    );
  });
});

describe("comment pin visibility", () => {
  it("hides pins before their touch area hits a sticky header and restores them on scroll back", () => {
    const anchor = { x: 25, y: 15, space: "document" as const };
    const scrolled = (scrollY: number) => metrics({ scrollY, topInset: 60 });
    assert.deepEqual(visibleCommentPin(anchor, scrolled(220)), {
      left: 50,
      top: 20,
    });
    assert.equal(visibleCommentPin(anchor, scrolled(221)), null);
    assert.equal(visibleCommentPin(anchor, scrolled(270)), null);
    assert.deepEqual(visibleCommentPin(anchor, scrolled(200)), {
      left: 50,
      top: 25,
    });
    assert.equal(visibleCommentPin({ x: 5, y: 12 }, scrolled(200)), null);
    assert.deepEqual(visibleCommentPin({ x: 5, y: 12 }, null), {
      left: 5,
      top: 12,
    });
    assert.equal(visibleCommentPin(anchor, metrics({ scrollY: 305 })), null);
  });
});

describe("comment pins", () => {
  it("renders document anchors in viewport space as content scrolls", () => {
    const anchor = { x: 35, y: 30, space: "document" as const };
    assert.deepEqual(commentPinPosition(anchor, metrics()), {
      left: 70,
      top: 150,
    });
    assert.deepEqual(
      commentPinPosition(anchor, metrics({ scrollX: 100, scrollY: 400 })),
      { left: 50, top: 50 },
    );
  });

  it("keeps legacy and unmeasured anchors at stored percentages", () => {
    assert.equal(commentPinPosition({}, metrics()), null);
    assert.deepEqual(commentPinPosition({ x: 20, y: 30 }, metrics()), {
      left: 20,
      top: 30,
    });
    assert.deepEqual(
      commentPinPosition({ x: 20, y: 30, space: "document" }, null),
      { left: 20, top: 30 },
    );
    assert.deepEqual(
      commentPinPosition(
        { x: 20, y: 30, space: "document" },
        EMPTY_PREVIEW_METRICS,
      ),
      { left: 20, top: 30 },
    );
  });
});

describe("comment formatting", () => {
  it("formats relative comment times", () => {
    const now = 1_700_000_000_000;
    assert.equal(relativeCommentTime(now - 10_000, now), "now");
    assert.equal(relativeCommentTime(now - 5 * 60_000, now), "5m");
    assert.equal(relativeCommentTime(now - 2 * 3_600_000, now), "2h");
    assert.equal(relativeCommentTime(now - 8 * 86_400_000, now), "8d");
    assert.equal(relativeCommentTime(now - 60 * 86_400_000, now), "2mo");
    assert.equal(relativeCommentTime(now - 400 * 86_400_000, now), "1y");
  });

  it("groups replies under their root comment", () => {
    const base = {
      artifactId: "a1",
      versionId: null,
      threadId: "t1",
      authorUserId: "u1",
      authorName: "Jonah",
      body: "body",
      anchor: {},
      status: "open" as const,
      createdAt: 1,
      updatedAt: 1,
    };
    const comments = [
      { ...base, id: "root", parentId: null, body: "root" },
      { ...base, id: "reply", parentId: "root", body: "reply" },
      { ...base, id: "nested", parentId: "reply", body: "nested" },
      { ...base, id: "self", parentId: "self", body: "self" },
      { ...base, id: "orphan", parentId: "missing", body: "orphan" },
    ];
    const threads = groupCommentThreads(comments);
    assert.equal(threads.length, 3);
    assert.equal(threads[0]?.root.id, "root");
    assert.deepEqual(
      threads[0]?.replies.map(reply => reply.id),
      ["reply", "nested"],
    );
    assert.equal(threads[1]?.root.id, "self");
    assert.equal(threads[2]?.root.id, "orphan");
    assert.deepEqual(threads[2]?.replies, []);
  });
});

describe("board comment mapping", () => {
  it("maps board threads into Studio root and reply comments", () => {
    const comments = boardThreadsToStudioComments([
      boardThread("bt1", [
        {
          id: "m1",
          body: "Root comment",
          createdAt: 1,
          author: { id: "u1", email: "ada@example.com", name: "Ada" },
        },
        {
          id: "m2",
          body: "Agent reply",
          createdAt: 2,
          author: { id: "agent-breezy", email: "", name: null },
        },
      ]),
      boardThread(
        "bt2",
        [
          {
            id: "m3",
            body: "Resolved",
            createdAt: 3,
            author: { id: "u2", email: "bob@example.com", name: null },
          },
        ],
        { resolvedAt: 4 },
      ),
    ]);
    assert.equal(comments.length, 3);
    assert.deepEqual(comments[0], {
      id: "bt1",
      parentId: null,
      authorUserId: "u1",
      authorName: "Ada",
      body: "Root comment",
      status: "open",
      createdAt: 1,
      updatedAt: 3,
      anchor: {},
    });
    assert.equal(comments[1]?.parentId, "bt1");
    assert.equal(commentAuthorName(comments[1]!), "Breezy");
    assert.equal(comments[2]?.authorName, "bob@example.com");
    assert.equal(comments[2]?.status, "resolved");
  });
});

describe("comment working state", () => {
  const base = {
    id: "c1",
    artifactId: "a1",
    versionId: null,
    threadId: "t1",
    parentId: null,
    authorUserId: "agent-astra",
    authorName: "Astra",
    anchor: {},
    status: "open" as const,
    createdAt: 1,
    updatedAt: 1,
  };
  it("detects working bodies and progress steps", () => {
    assert.equal(commentIsAgent({ ...base, body: "Done" }), true);
    assert.equal(
      commentIsAgent({ ...base, authorUserId: "u1", body: "Done" }),
      false,
    );
    assert.equal(commentAuthorName({ ...base, body: "Done" }), "Breezy");
    assert.equal(
      commentAuthorName({
        ...base,
        authorUserId: "u1",
        authorName: "Ada",
        body: "Done",
      }),
      "Ada",
    );
    assert.equal(commentWorkingStep({ ...base, body: "Working on this…" }), "");
    assert.equal(
      commentWorkingStep({
        ...base,
        body: "Working on this — Running sandbox_exec…",
      }),
      "Running sandbox_exec",
    );
    assert.equal(commentWorkingStep({ ...base, body: "Fixed it" }), null);
    assert.equal(
      commentWorkingStep({
        ...base,
        authorUserId: "u1",
        body: "Working on this — test…",
      }),
      null,
    );
  });
});

describe("comment agent preference", () => {
  it("defaults auto-send on and honors stored opt-out", () => {
    assert.equal(parseAutoSendAgentValue(null), true);
    assert.equal(parseAutoSendAgentValue(undefined), true);
    assert.equal(parseAutoSendAgentValue("true"), true);
    assert.equal(parseAutoSendAgentValue("false"), false);
    assert.equal(parseAutoSendAgentValue("0"), false);
  });
});

describe("comment popover placement", () => {
  it("keeps flipped comment cards below the preview header", () => {
    const position = commentPopoverPlacement({
      point: { x: 160, y: 210 },
      stage: { width: 320, height: 400 },
      popover: { width: 300, height: 240 },
      topInset: 68,
    });
    assert.equal(position.top, 76);
  });
  it("prefers beside and below the click when there is room", () => {
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 100, y: 80 },
        stage: { width: 500, height: 400 },
        popover: { width: 220, height: 140 },
      }),
      { left: 110, top: 90 },
    );
  });

  it("flips above and left and clamps inside the stage", () => {
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 450, y: 350 },
        stage: { width: 500, height: 400 },
        popover: { width: 220, height: 140 },
      }),
      { left: 220, top: 200 },
    );
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 270, y: 10 },
        stage: { width: 300, height: 200 },
        popover: { width: 280, height: 180 },
      }),
      { left: 8, top: 8 },
    );
  });
});
