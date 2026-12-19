import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseTestResults } from "../src/shell/engine/test-results";

const VITEST_OUTPUT = ` ✓ tests/alpha.test.ts (2 tests) 5ms
   ✓ adds numbers 2ms
   × rejects bad input 1ms
     → expected 1 to equal 2
 ✓ tests/beta.test.ts (1 test) 1ms
   ✓ creates thing

 Test Files  1 failed | 1 passed (2)
      Tests  1 failed | 2 passed (3)
   Start at  12:00:00
   Duration  1.23s`;

const NODE_TAP_OUTPUT = `TAP version 13
ok 1 - adds numbers
not ok 2 - fails clearly
  # SKIP ignored one
# tests 3
# pass 1
# fail 1
# skipped 1
# duration_ms 12.5`;

const NODE_SPEC_OUTPUT = `✔ adds numbers (1.2ms)
✖ fails clearly (2.3ms)
﹣ skipped thing
ℹ tests 3
ℹ pass 1
ℹ fail 1
ℹ skipped 1
ℹ duration_ms 14.1`;

const PYTEST_OUTPUT = `tests/test_math.py::test_add PASSED
tests/test_math.py::test_bad FAILED
FAILED tests/test_math.py::test_bad - assert 1 == 2
==== 1 failed, 1 passed in 0.42s ====`;

describe("parseTestResults vitest", () => {
  it("parses summary, suites, cases, durations and failure notes", () => {
    const parsed = parseTestResults(VITEST_OUTPUT);
    assert.equal(parsed?.framework, "vitest");
    assert.deepEqual(parsed?.summary, {
      passed: 2,
      failed: 1,
      skipped: 0,
      total: 3,
      durationMs: 1230,
    });
    assert.deepEqual(parsed?.cases, [
      {
        name: "adds numbers",
        suite: "tests/alpha.test.ts",
        status: "passed",
        durationMs: 2,
      },
      {
        name: "rejects bad input",
        suite: "tests/alpha.test.ts",
        status: "failed",
        durationMs: 1,
        error: "expected 1 to equal 2",
      },
      {
        name: "creates thing",
        suite: "tests/beta.test.ts",
        status: "passed",
      },
    ]);
  });
});

describe("parseTestResults node:test", () => {
  it("parses TAP and spec reporters", () => {
    const tap = parseTestResults(NODE_TAP_OUTPUT);
    assert.equal(tap?.framework, "node-test");
    assert.deepEqual(tap?.summary, {
      passed: 1,
      failed: 1,
      skipped: 1,
      total: 3,
      durationMs: 13,
    });
    assert.deepEqual(
      tap?.cases.map(item => [item.name, item.status]),
      [
        ["adds numbers", "passed"],
        ["fails clearly", "failed"],
      ],
    );
    const spec = parseTestResults(NODE_SPEC_OUTPUT);
    assert.equal(spec?.framework, "node-test");
    assert.deepEqual(
      spec?.cases.map(item => [item.name, item.status, item.durationMs]),
      [
        ["adds numbers", "passed", 1],
        ["fails clearly", "failed", 2],
        ["skipped thing", "skipped", undefined],
      ],
    );
  });
});

describe("parseTestResults pytest and fallback", () => {
  it("parses pytest output and wrapped sandbox output", () => {
    const wrapped = `exit 1\n\nstdout:\n${PYTEST_OUTPUT}\n\nstderr:\n(empty)`;
    const parsed = parseTestResults(wrapped);
    assert.equal(parsed?.framework, "pytest");
    assert.deepEqual(parsed?.summary, {
      passed: 1,
      failed: 1,
      skipped: 0,
      total: 2,
      durationMs: 420,
    });
    assert.deepEqual(
      parsed?.cases.map(item => [item.name, item.status, item.error]),
      [
        ["tests/test_math.py::test_add", "passed", undefined],
        ["tests/test_math.py::test_bad", "failed", "assert 1 == 2"],
      ],
    );
  });

  it("returns null for ordinary command output", () => {
    assert.equal(parseTestResults("hello world\nno tests here"), null);
    assert.equal(parseTestResults("exit 0\n\nstdout:\nok\n\nstderr:\n"), null);
  });
});
