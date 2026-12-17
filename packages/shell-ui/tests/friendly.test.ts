import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import {
  friendlyRunStatus,
  friendlyThought,
  friendlyToolLabel,
  parseToolArgs,
} from "../src/shell/engine/friendly";

describe("friendly offline parsing", () => {
  it("parses tool arguments safely", () => {
    assert.deepEqual(parseToolArgs('{"path":"a.ts"}'), { path: "a.ts" });
    assert.deepEqual(parseToolArgs("not json"), {});
    assert.deepEqual(parseToolArgs("[1,2]"), {});
    assert.deepEqual(parseToolArgs(""), {});
  });

  it("summarizes thoughts as collapsed labels", () => {
    assert.deepEqual(
      friendlyThought("## Plan\n\nCheck **files** first.", "done"),
      {
        title: "Thought",
        detail: "Plan Check files first.",
      },
    );
    assert.equal(friendlyThought("", "streaming").title, "Thinking…");
    assert.equal(friendlyThought("", "done").detail, "");
  });
});

describe("friendly workspace tool labels", () => {
  it("describes sandbox tools", () => {
    assert.equal(
      friendlyToolLabel("sandbox_exec", '{"command":"npm test"}', "running"),
      "Running `npm test`",
    );
    assert.equal(
      friendlyToolLabel("sandbox_exec", '{"command":"npm test"}', "done"),
      "Ran `npm test`",
    );
    assert.equal(friendlyToolLabel("sandbox_exec", "{}"), "Running a command");
    assert.equal(
      friendlyToolLabel(
        "sandbox_read",
        '{"path":"/workspace/site/index.html"}',
      ),
      "Reading “index.html”",
    );
    assert.equal(
      friendlyToolLabel("sandbox_write", '{"path":"notes.md"}', "done"),
      "Wrote “notes.md”",
    );
    assert.equal(friendlyToolLabel("sandbox_list"), "Looking through files");
    assert.equal(
      friendlyToolLabel("sandbox_delete", '{"path":"/tmp/x.txt"}'),
      "Removing “x.txt”",
    );
  });

  it("describes web and file tools", () => {
    assert.equal(
      friendlyToolLabel("web_search", '{"query":"sprites port proxy"}'),
      "Searching the web for “sprites port proxy”",
    );
    assert.equal(friendlyToolLabel("web_search"), "Searching the web");
    assert.equal(
      friendlyToolLabel("web_fetch", '{"url":"https://docs.example.com/a"}'),
      "Reading docs.example.com",
    );
    assert.equal(friendlyToolLabel("web_fetch"), "Reading a web page");
    assert.equal(friendlyToolLabel("attach_file"), "Attaching a file");
  });
});

describe("friendly publishing tool labels", () => {
  it("describes artifact and site tools", () => {
    assert.equal(
      friendlyToolLabel("publish_artifact", '{"title":"Landing Page"}'),
      "Publishing “Landing Page”",
    );
    assert.equal(
      friendlyToolLabel("publish_artifact", "{}", "done"),
      "Published a preview",
    );
    assert.equal(
      friendlyToolLabel("resolve_artifact_comment", "{}", "done"),
      "Resolved a comment",
    );
    assert.equal(
      friendlyToolLabel("expose_port", '{"port":3000}'),
      "Publishing a live site on port 3000",
    );
    assert.equal(
      friendlyToolLabel("expose_port", "{}", "done"),
      "Published a live site",
    );
    assert.equal(friendlyToolLabel("list_sites"), "Checking live sites");
    assert.equal(
      friendlyToolLabel("remove_site", "{}", "done"),
      "Took a site offline",
    );
  });
});

describe("friendly schedule and fallback labels", () => {
  it("describes schedule, style, and unknown tools", () => {
    assert.equal(
      friendlyToolLabel("schedule_create", "{}", "done"),
      "Set a reminder",
    );
    assert.equal(friendlyToolLabel("schedule_list"), "Checking reminders");
    assert.equal(
      friendlyToolLabel("schedule_cancel", "{}", "done"),
      "Canceled a reminder",
    );
    assert.equal(
      friendlyToolLabel("set_style_guide", "{}", "done"),
      "Updated the style guide",
    );
    assert.equal(
      friendlyToolLabel("custom_tool", "{}", "error"),
      "Using custom tool",
    );
    assert.equal(
      friendlyToolLabel("custom_tool", "{}", "done"),
      "Used custom tool",
    );
  });
});

const run = (overrides: Partial<IThreadRun>): IThreadRun => ({
  id: "r1",
  threadId: "t1",
  startedAt: 1,
  status: "running",
  parts: [],
  ...overrides,
});

describe("friendly run status", () => {
  it("handles terminal and empty runs", () => {
    assert.equal(friendlyRunStatus(run({ status: "queued" })), "Queued…");
    assert.equal(friendlyRunStatus(run({ status: "aborted" })), "Stopped");
    assert.equal(
      friendlyRunStatus(run({ status: "error", error: "boom" })),
      "Something went wrong",
    );
    assert.equal(friendlyRunStatus(run({ status: "completed" })), "Done");
    assert.equal(friendlyRunStatus(run({})), "Working on it…");
  });

  it("describes the current active step", () => {
    assert.equal(
      friendlyRunStatus(
        run({
          parts: [
            {
              type: "tool",
              callId: "c1",
              name: "sandbox_read",
              status: "running",
              input: '{"path":"/workspace/a.md"}',
            },
          ],
        }),
      ),
      "Reading “a.md”",
    );
    assert.equal(
      friendlyRunStatus(
        run({ parts: [{ type: "thought", text: "hm", status: "streaming" }] }),
      ),
      "Thinking…",
    );
    assert.equal(
      friendlyRunStatus(
        run({ parts: [{ type: "progress", text: "Rendering preview" }] }),
      ),
      "Rendering preview",
    );
  });
});
