import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  buildShellExecUrl,
  parseShellDimensions,
  parseShellServerText,
} from "../src/sandboxes/shell";
import type { Env } from "../src/env";

const env = { SPRITE_API_URL: "https://sprites.example.test" } as Env;

describe("workspace shell session helpers", () => {
  it("clamps terminal rows and columns", () => {
    assert.deepEqual(parseShellDimensions(undefined, undefined), {
      rows: 30,
      cols: 120,
    });
    assert.deepEqual(parseShellDimensions("24", "80"), { rows: 24, cols: 80 });
    assert.deepEqual(parseShellDimensions("500", "-5"), { rows: 200, cols: 1 });
  });

  it("parses session_info and exit frames while ignoring other text", () => {
    assert.deepEqual(
      parseShellServerText(
        JSON.stringify({ type: "session_info", session_id: "s1", tty: true }),
      ),
      { type: "session_info", session_id: "s1", tty: true },
    );
    assert.deepEqual(
      parseShellServerText(JSON.stringify({ type: "exit", exit_code: 0 })),
      { type: "exit", exit_code: 0 },
    );
    assert.equal(parseShellServerText("not-json"), null);
    assert.equal(parseShellServerText(JSON.stringify({ type: "other" })), null);
  });
});

describe("workspace shell upstream URLs", () => {
  it("builds a new bash PTY session URL", () => {
    const url = buildShellExecUrl(env, "ws-1", "sb-1", {
      rows: 24,
      cols: 80,
    });
    assert.equal(
      url.origin + url.pathname,
      "https://sprites.example.test/v1/sprites/shell-ws-1-sb-1/exec",
    );
    assert.deepEqual(url.searchParams.getAll("cmd"), ["/bin/bash", "-l"]);
    assert.equal(url.searchParams.get("tty"), "true");
    assert.equal(url.searchParams.get("dir"), "/workspace");
    assert.deepEqual(url.searchParams.getAll("env"), [
      "TERM=xterm-256color",
      "COLORTERM=truecolor",
    ]);
    assert.equal(url.searchParams.get("rows"), "24");
    assert.equal(url.searchParams.get("cols"), "80");
    assert.equal(url.searchParams.has("id"), false);
  });

  it("builds a reattach URL with replay output offset", () => {
    const url = buildShellExecUrl(env, "ws-1", "sb-1", {
      rows: 24,
      cols: 80,
      sessionId: "session-1",
    });
    assert.equal(url.searchParams.get("id"), "session-1");
    assert.equal(url.searchParams.get("output_offset"), "0");
    assert.deepEqual(url.searchParams.getAll("cmd"), []);
    assert.equal(url.searchParams.get("tty"), "true");
  });
});
