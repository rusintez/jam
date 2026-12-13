import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IBoardSnapshot } from "@uikit/protocol";
import {
  boardCodeDefinition,
  editBoardDefinition,
  shellDefinition,
} from "../src/agent/tool-schemas";
import {
  fallbackText,
  parsePromptInput,
  requestText,
  suggestionContext,
  toolText,
  withBoardContext,
} from "../src/agent/context";
import {
  assistantActions,
  assistantText,
  parseActions,
} from "../src/agent/messages";
import { emptyBoard } from "../src/agent/board";
import { imageAction, readDataImage } from "../src/agent/tools/images";
import { skillCommand, skillTarget } from "../src/agent/tools/sprite";

const snapshot: IBoardSnapshot = {
  doc: {
    version: 1,
    title: "Test board",
    objects: {
      a: { id: "a", kind: "sticky", text: "Ingest", color: "#fef3c7" },
    },
    connectors: [],
    sizes: { a: { width: 200, height: 120 } },
    order: ["a"],
  },
  positions: { a: { x: 100, y: 100 } },
};

describe("agent tool schemas", () => {
  it("keeps tool names and replay modes", () => {
    assert.equal(editBoardDefinition.name, "edit_board");
    assert.equal(editBoardDefinition.replay, "safe");
    assert.equal(boardCodeDefinition.name, "board_code");
    assert.equal(shellDefinition.replay, "unsafe");
  });
});

describe("agent context helpers", () => {
  it("serializes the board request", () => {
    const text = requestText("wire", "hello", " suffix");
    assert.match(text, /^Board wire:\nwire\n\nDelta rule:/);
    assert.match(text, /User request:\nhello suffix$/);
  });

  it("only prefixes a task when a board wire exists", () => {
    assert.equal(withBoardContext("", "do it"), "do it");
    assert.equal(
      withBoardContext("wire", "do it"),
      "Board wire:\nwire\n\nTask:\ndo it",
    );
  });

  it("chooses fallback text by reason and action count", () => {
    assert.equal(fallbackText(undefined, 1), "Edited the board with 1 change.");
    assert.equal(
      fallbackText("no_model", 0),
      "The model was unavailable for that turn. Please try again.",
    );
    assert.equal(
      fallbackText("turn_limit", 0),
      "The agent hit its tool-round limit. Try a narrower request, or ask it to continue.",
    );
  });
});

describe("agent context serialization", () => {
  it("builds suggestion context from board objects", () => {
    const data = JSON.parse(suggestionContext(snapshot, ["a"])) as {
      title: string;
      selected: string[];
      objects: { id: string; kind: string; text: string }[];
    };
    assert.equal(data.title, "Test board");
    assert.deepEqual(data.selected, ["a"]);
    assert.deepEqual(data.objects, [
      { id: "a", kind: "sticky", text: "Ingest" },
    ]);
  });

  it("joins and clips tool output text", () => {
    assert.equal(
      toolText([{ type: "text", text: "one" }, { text: "two" }, null]),
      "one\ntwo",
    );
    assert.equal(toolText("nope"), "");
  });

  it("validates prompt input", () => {
    const missing = parsePromptInput(null);
    assert.ok(missing instanceof Response);
    assert.equal(missing.status, 400);
    const parsed = parsePromptInput({ message: " hi ", context: "ctx" });
    assert.deepEqual(parsed, {
      message: "hi",
      context: "ctx",
      attachments: [],
    });
  });
});

describe("agent message helpers", () => {
  it("parses valid actions and drops invalid ones", () => {
    assert.equal(parseActions('[{"type":"set_title","title":"x"}]').length, 1);
    assert.deepEqual(parseActions("not json"), []);
    assert.deepEqual(parseActions('{"type":"set_title"}'), []);
  });

  it("extracts assistant text and edit actions", () => {
    const message = {
      content: [
        { type: "text", text: " hello " },
        {
          type: "toolCall",
          name: "edit_board",
          arguments: { actions: [{ type: "set_title", title: "x" }] },
        },
      ],
    };
    assert.equal(assistantText(message), "hello");
    assert.equal(assistantActions(message)?.length, 1);
  });
});

describe("agent board helpers", () => {
  it("builds an empty board snapshot", () => {
    assert.deepEqual(emptyBoard(), {
      doc: {
        version: 1,
        title: "Untitled board",
        objects: {},
        connectors: [],
        sizes: {},
        order: [],
      },
      positions: {},
    });
  });
});

describe("agent tool helpers", () => {
  it("decodes base64 data images", () => {
    assert.deepEqual(readDataImage("data:image/png;base64,aGVsbG8="), {
      body: new Uint8Array([104, 101, 108, 108, 111]),
      type: "image/png",
    });
    assert.equal(readDataImage("https://example.com/a.png"), null);
  });

  it("defaults image action placement and size", () => {
    assert.deepEqual(imageAction({}, "/api/assets/a/b"), {
      type: "add_image",
      src: "/api/assets/a/b",
      alt: "Image",
      x: 100,
      y: 100,
      width: 320,
      height: 240,
      icon: undefined,
    });
  });

  it("resolves sprite skill targets and commands", () => {
    const target = skillTarget({ name: "brand", reference: "safety.md" });
    assert.ok(target);
    assert.equal(
      target.target,
      "/home/sprite/.pi/agent/skills/brand/references/safety.md",
    );
    assert.match(
      skillCommand({ ...target, file: target.target }),
      /cat .*safety\.md$/,
    );
    assert.equal(skillTarget({ reference: "../secret.md" }), null);
  });
});
