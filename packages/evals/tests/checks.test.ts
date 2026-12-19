import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { evaluateExpectations } from "../src/checks";
import type { IEvalTrace, IEvalToolCall } from "../src/types";

const call = (
  name: string,
  args: Record<string, unknown> = {},
  extra: Partial<IEvalToolCall> = {},
): IEvalToolCall => ({ id: `${name}-id`, name, args, ...extra });

const trace = (toolCalls: IEvalToolCall[]): IEvalTrace => ({
  toolCalls,
  finalText: "Done.",
  status: "done",
  imageActions: [],
  storedAssets: [],
});

const imageCalls = [
  call("activate_skill", { name: "board-images" }),
  call("search_images", { query: "mountains" }),
  call("insert_image", {
    url: "https://example.com/mountain.jpg",
    x: 10,
    y: 20,
  }),
  call("edit_board", { actions: [{ type: "add_image" }] }),
];

const failingCalls = [
  call("activate_skill", { name: "board-content" }),
  call("edit_board", { actions: [{ type: "add_comment" }] }, { isError: true }),
];

const matchingExpectation = {
  tools: ["search_images", "insert_image"],
  toolSequence: ["activate_skill", "search_images", "insert_image"],
  toolArgs: {
    search_images: (args: Record<string, unknown>) =>
      args.query === "mountains",
  },
  actions: [{ type: "add_image" }],
};

describe("eval tool expectations", () => {
  it("passes matching tools, sequence, args, and actions", () => {
    const failures = evaluateExpectations(
      matchingExpectation,
      trace(imageCalls),
    );
    assert.deepEqual(failures, []);
  });

  it("passes when the expected skill is activated", () => {
    const failures = evaluateExpectations(
      { skill: "board-images" },
      trace(imageCalls),
    );
    assert.deepEqual(failures, []);
  });

  it("checks image actions emitted by image tools", () => {
    const failures = evaluateExpectations(
      { imageActions: [{ type: "add_image" }] },
      {
        ...trace([]),
        imageActions: [
          {
            type: "add_image",
            src: "/api/assets/doc-1/asset-1",
            x: 10,
            y: 20,
          },
        ],
      },
    );
    assert.deepEqual(failures, []);
  });

  it("reports missing, forbidden, and out-of-order calls", () => {
    const failures = evaluateExpectations(
      {
        tools: ["search_images"],
        forbiddenTools: ["edit_board"],
        toolSequence: ["search_images", "insert_image"],
      },
      trace(failingCalls),
    );
    assert.ok(failures.some(failure => failure.includes("search_images")));
    assert.ok(failures.some(failure => failure.includes("must not be called")));
    assert.ok(failures.some(failure => failure.includes("tool sequence")));
  });
});

describe("eval image and error expectations", () => {
  it("requires tool errors and no image actions", () => {
    const errored = {
      ...trace([]),
      toolCalls: [call("generate_image", {}, { isError: true })],
    };
    assert.deepEqual(
      evaluateExpectations(
        { toolErrors: ["generate_image"], noImageActions: true },
        errored,
      ),
      [],
    );
    const missingError = evaluateExpectations(
      { toolErrors: ["generate_image"] },
      trace([]),
    );
    assert.ok(
      missingError.some(failure => failure.includes("return an error")),
    );
    const imageAction = evaluateExpectations(
      { noImageActions: true },
      {
        ...trace([]),
        imageActions: [
          { type: "add_image", src: "/api/assets/doc-1/a", x: 1, y: 2 },
        ],
      },
    );
    assert.ok(
      imageAction.some(failure => failure.includes("no image actions")),
    );
  });
});

describe("eval behavior expectations", () => {
  it("reports skill, action, and tool-error failures", () => {
    const failures = evaluateExpectations(
      {
        skill: "board-images",
        actions: [{ type: "add_sticky" }],
        noToolErrors: true,
      },
      trace(failingCalls),
    );
    assert.ok(failures.some(failure => failure.includes("board-images")));
    assert.ok(failures.some(failure => failure.includes("add_sticky")));
    assert.ok(failures.some(failure => failure.includes("returned an error")));
  });

  it("fails noTools when the model calls a tool", () => {
    const failures = evaluateExpectations(
      { noTools: true },
      trace([call("board_outline")]),
    );
    assert.ok(failures.some(failure => failure.includes("no tool calls")));
  });

  it("checks final text with a regex", () => {
    const failures = evaluateExpectations({ finalText: /Friday/ }, trace([]));
    assert.ok(failures.some(failure => failure.includes("did not match")));
  });
});
