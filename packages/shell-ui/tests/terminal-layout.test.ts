import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clampTerminalHeight,
  parseTerminalHeight,
  parseTerminalServerText,
  TERMINAL_DEFAULT_HEIGHT,
  TERMINAL_MAX_HEIGHT,
  TERMINAL_MIN_HEIGHT,
  terminalSocketPath,
  terminalSocketUrl,
} from "../src/shell/engine/terminal";

describe("terminal dock layout", () => {
  it("clamps and restores terminal height preference", () => {
    assert.equal(clampTerminalHeight(280), 280);
    assert.equal(clampTerminalHeight(10), TERMINAL_MIN_HEIGHT);
    assert.equal(clampTerminalHeight(9999), TERMINAL_MAX_HEIGHT);
    assert.equal(parseTerminalHeight(null), TERMINAL_DEFAULT_HEIGHT);
    assert.equal(parseTerminalHeight(""), TERMINAL_DEFAULT_HEIGHT);
    assert.equal(parseTerminalHeight("nope"), TERMINAL_DEFAULT_HEIGHT);
    assert.equal(parseTerminalHeight("420"), 420);
  });

  it("builds websocket URLs from the current origin", () => {
    assert.equal(
      terminalSocketPath("w 1", "sb/1", "tab 1"),
      "/api/shell/workspaces/w%201/sandboxes/sb%2F1/shell/ws?tabId=tab%201",
    );
    assert.equal(
      terminalSocketUrl("w1", "sb1", "tab1", "https://breezy.zsx.app"),
      "wss://breezy.zsx.app/api/shell/workspaces/w1/sandboxes/sb1/shell/ws?tabId=tab1",
    );
    assert.equal(
      terminalSocketUrl("w1", "sb1", undefined, "http://localhost:5175"),
      "ws://localhost:5175/api/shell/workspaces/w1/sandboxes/sb1/shell/ws",
    );
  });

  it("parses terminal control frames", () => {
    assert.deepEqual(
      parseTerminalServerText(
        JSON.stringify({ type: "session_info", session_id: "s1", tty: true }),
      ),
      { type: "session_info", session_id: "s1", tty: true },
    );
    assert.deepEqual(
      parseTerminalServerText(JSON.stringify({ type: "exit", exit_code: 2 })),
      { type: "exit", exit_code: 2 },
    );
    assert.equal(parseTerminalServerText("not-json"), null);
    assert.equal(parseTerminalServerText('{"type":"other"}'), null);
  });
});
