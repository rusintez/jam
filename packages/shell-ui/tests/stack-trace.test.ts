import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseStackTrace } from "../src/shell/engine/stack-trace";

const v8Trace = [
  "TypeError: boom",
  "    at run (file:///workspace/app.ts:12:5)",
  "    at node:internal/process:1:1",
  "    at /workspace/app.ts:20:3",
].join("\n");

const pythonTrace = [
  "Traceback (most recent call last):",
  '  File "/workspace/main.py", line 3, in <module>',
  "    main()",
  '  File "/workspace/main.py", line 2, in main',
  "    raise ValueError('bad')",
  "ValueError: bad",
].join("\n");

describe("stack trace parsing", () => {
  it("parses V8 stack traces and marks internal frames", () => {
    const parsed = parseStackTrace(v8Trace);
    assert.ok(parsed);
    assert.equal(parsed.errorType, "TypeError");
    assert.equal(parsed.errorMessage, "boom");
    assert.equal(parsed.frames.length, 3);
    assert.deepEqual(parsed.frames[0], {
      raw: "at run (file:///workspace/app.ts:12:5)",
      functionName: "run",
      filePath: "file:///workspace/app.ts",
      lineNumber: 12,
      columnNumber: 5,
      isInternal: false,
    });
    assert.equal(parsed.frames[1]?.isInternal, true);
    assert.equal(parsed.frames[2]?.functionName, null);
  });

  it("parses Python tracebacks", () => {
    const parsed = parseStackTrace(pythonTrace);
    assert.ok(parsed);
    assert.equal(parsed.errorType, "ValueError");
    assert.equal(parsed.errorMessage, "bad");
    assert.equal(parsed.frames.length, 2);
    assert.equal(parsed.frames[1]?.functionName, "main");
    assert.equal(parsed.frames[1]?.lineNumber, 2);
  });
});

describe("stack trace envelopes", () => {
  it("unwraps sandbox output and strips ANSI codes", () => {
    const wrapped = JSON.stringify({
      exit: 1,
      stdout: "",
      stderr: "\u001b[31mError: failed\u001b[0m\n    at x (/app/index.js:4:2)",
    });
    const parsed = parseStackTrace(wrapped);
    assert.ok(parsed);
    assert.equal(parsed.errorMessage, "failed");
    assert.equal(parsed.frames[0]?.filePath, "/app/index.js");
    assert.equal(parsed.raw.includes("\u001b"), false);
  });

  it("ignores ordinary non-stack output", () => {
    assert.equal(parseStackTrace("all good\nno stack here"), null);
  });
});
