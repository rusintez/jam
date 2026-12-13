import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { CommentThread } from "../src/board/comments";
import {
  commentDraftAt,
  commentFocusPan,
  placeCommentThreads,
} from "../src/board/surface/comments-placement";

const thread = (overrides: Partial<CommentThread> = {}): CommentThread => ({
  id: "thread",
  x: 10,
  y: 20,
  createdAt: 1,
  updatedAt: 2,
  createdBy: "user",
  resolvedAt: null,
  objectId: null,
  offsetX: null,
  offsetY: null,
  unread: false,
  messages: [],
  ...overrides,
});

const source = {
  order: ["a", "b"],
  positions: {
    a: { x: 100, y: 100 },
    b: { x: 200, y: 200 },
  },
  sizes: {
    a: { width: 100, height: 100 },
    b: { width: 50, height: 50 },
  },
};

describe("comment placement helpers", () => {
  it("anchors threads to their object offsets", () => {
    const anchored = thread({
      objectId: "a",
      offsetX: 12,
      offsetY: 24,
    });
    const [placed] = placeCommentThreads([anchored], source.positions);
    assert.equal(placed.x, 112);
    assert.equal(placed.y, 124);

    const free = thread();
    const [unchanged] = placeCommentThreads([free], source.positions);
    assert.equal(unchanged, free);

    const missing = thread({ objectId: "missing", offsetX: 1, offsetY: 2 });
    const [orphan] = placeCommentThreads([missing], source.positions);
    assert.equal(orphan, missing);

    const noOffset = thread({ objectId: "a" });
    const [unpositioned] = placeCommentThreads([noOffset], source.positions);
    assert.equal(unpositioned, noOffset);
  });

  it("finds the topmost object under a point", () => {
    const draft = commentDraftAt({ x: 225, y: 225 }, source);
    assert.equal(draft.objectId, "b");
    assert.equal(draft.offsetX, 25);
    assert.equal(draft.offsetY, 25);
  });

  it("returns a free draft outside every object", () => {
    const draft = commentDraftAt({ x: 0, y: 0 }, source);
    assert.equal(draft.objectId, undefined);
    assert.equal(draft.x, 0);
    assert.equal(draft.y, 0);
    assert.equal(draft.offsetX, undefined);
    assert.equal(draft.offsetY, undefined);
  });

  it("skips objects without a position or size", () => {
    const draft = commentDraftAt(
      { x: 150, y: 150 },
      {
        order: ["missing", "a"],
        positions: { a: { x: 100, y: 100 } },
        sizes: {},
      },
    );
    assert.equal(draft.objectId, undefined);

    const covered = commentDraftAt(
      { x: 150, y: 150 },
      { ...source, order: ["a", "missing"] },
    );
    assert.equal(covered.objectId, "a");
  });

  it("pans the viewport to bring a comment into view", () => {
    assert.deepEqual(
      commentFocusPan({
        screen: { x: 400, y: 300 },
        commentsOpen: false,
        viewportWidth: 800,
        viewportHeight: 600,
      }),
      { dx: 0, dy: 0 },
    );
    assert.deepEqual(
      commentFocusPan({
        screen: { x: 20, y: 40 },
        commentsOpen: false,
        viewportWidth: 800,
        viewportHeight: 600,
      }),
      { dx: 80, dy: 60 },
    );
    assert.deepEqual(
      commentFocusPan({
        screen: { x: 20, y: 40 },
        commentsOpen: true,
        viewportWidth: 800,
        viewportHeight: 600,
      }),
      { dx: 330, dy: 60 },
    );
    assert.deepEqual(
      commentFocusPan({
        screen: { x: 780, y: 560 },
        commentsOpen: false,
        viewportWidth: 800,
        viewportHeight: 600,
      }),
      { dx: -80, dy: -80 },
    );
  });
});
