import { describe, it } from "vitest";
import assert from "node:assert/strict";
import type {
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import {
  filterDriveArtifacts,
  filterDriveBoards,
} from "../src/shell/engine/drive";

const artifact = (
  title: string,
  kind: IArtifactSummary["kind"],
  threadTitle = "Thread",
  creatorName = "Astra",
): IArtifactSummary => ({
  id: title.toLowerCase(),
  workspaceId: "ws-1",
  projectId: null,
  threadId: "t-1",
  threadTitle,
  projectName: null,
  kind,
  title,
  currentVersionId: null,
  previewUrl: null,
  createdBy: "u-1",
  creatorName,
  createdAt: 1,
  updatedAt: 1,
  commentCount: 0,
  openCommentCount: 0,
  versionCount: 1,
});

const items = [
  artifact("Landing Page", "site", "Marketing", "Astra"),
  artifact("Q4 Deck", "deck", "Board update", "Astra"),
  artifact("Featureset Brief", "doc", "Planning", "Astra"),
  artifact("Brand Board", "design", "Identity", "Bob"),
];

describe("filterDriveArtifacts", () => {
  it("filters by kind and query", () => {
    assert.deepEqual(
      filterDriveArtifacts(items, { kind: "deck", query: "" }).map(
        item => item.title,
      ),
      ["Q4 Deck"],
    );
    assert.deepEqual(
      filterDriveArtifacts(items, { kind: "doc", query: "" }).map(
        item => item.title,
      ),
      ["Featureset Brief"],
    );
    assert.deepEqual(
      filterDriveArtifacts(items, { kind: "design", query: "" }).map(
        item => item.title,
      ),
      ["Brand Board"],
    );
    assert.deepEqual(
      filterDriveArtifacts(items, { kind: "all", query: "bob" }).map(
        item => item.title,
      ),
      ["Brand Board"],
    );
    assert.deepEqual(
      filterDriveArtifacts(items, { kind: "all", query: "marketing" }).map(
        item => item.title,
      ),
      ["Landing Page"],
    );
  });
});

const board = (title: string): IBoardSummary => ({
  id: title.toLowerCase(),
  workspaceId: "ws-1",
  title,
  role: "owner",
  updatedAt: 1,
  createdAt: 1,
  commentCount: 0,
  openCommentCount: 0,
});

describe("filterDriveBoards", () => {
  it("filters boards by kind and title", () => {
    const boards = [board("Launch Plan"), board("Retro")];
    assert.deepEqual(
      filterDriveBoards(boards, { kind: "deck", query: "" }),
      [],
    );
    assert.deepEqual(
      filterDriveBoards(boards, { kind: "board", query: "launch" }).map(
        item => item.title,
      ),
      ["Launch Plan"],
    );
    assert.deepEqual(
      filterDriveBoards(boards, { kind: "all", query: "" }).length,
      2,
    );
  });
});
