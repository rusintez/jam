export type ITestCaseStatus = "passed" | "failed" | "skipped" | "running";

export type ITestCase = {
  name: string;
  suite?: string;
  status: ITestCaseStatus;
  durationMs?: number;
  error?: string;
};

export type ITestSummary = {
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  durationMs?: number;
};

export type ITestRun = {
  framework: "vitest" | "pytest" | "node-test";
  summary: ITestSummary;
  cases: ITestCase[];
};

const ESC = String.fromCharCode(27);
const ANSI_RE = new RegExp(`${ESC}\\[[0-?]*[ -/]*[@-~]`, "g");
const SUMMARY_TOKEN_RE = /(\d+)\s+(passed|failed|skipped|todo|error)\b/g;

export const stripAnsi = (value: string) => value.replace(ANSI_RE, "");

const parseDurationMs = (text: string): number | undefined => {
  const ms = /(\d+(?:\.\d+)?)\s*ms\b/i.exec(text);
  if (ms) return Math.round(Number(ms[1]));
  const sec = /(\d+(?:\.\d+)?)\s*s\b/i.exec(text);
  return sec ? Math.round(Number(sec[1]) * 1000) : undefined;
};

const countsFrom = (line: string) => {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const match of line.matchAll(SUMMARY_TOKEN_RE)) {
    const count = Number(match[1]);
    if (match[2] === "passed") passed += count;
    else if (match[2] === "failed" || match[2] === "error") failed += count;
    else skipped += count;
  }
  return { passed, failed, skipped, total: passed + failed + skipped };
};

const unwrapSandboxOutput = (value: string) => {
  const wrapped =
    /^exit -?\d+\s*\n\s*stdout:\s*\n([\s\S]*?)\n\s*stderr:\s*\n([\s\S]*)$/.exec(
      value,
    );
  return wrapped ? `${wrapped[1] ?? ""}\n${wrapped[2] ?? ""}` : value;
};

const VITEST_STATUS: Record<string, ITestCaseStatus> = {
  "✓": "passed",
  "√": "passed",
  "×": "failed",
  "✗": "failed",
  "↓": "skipped",
};

const vitestSuiteOf = (line: string) => {
  const match =
    /^[✓√×✗↓❯]\s+(.+?\.(?:test|spec)\.[cm]?[jt]sx?)(?:\s+\(.*\))?/.exec(line);
  return match?.[1] ?? null;
};

const vitestCaseOf = (
  line: string,
  suite: string | undefined,
): ITestCase | null => {
  const match = /^([✓√×✗↓])\s+(.+?)(?:\s+(\d+)\s*ms)?$/.exec(line);
  if (!match) return null;
  const item: ITestCase = {
    name: (match[2] ?? "").trim(),
    status: VITEST_STATUS[match[1] ?? ""] ?? "failed",
  };
  if (suite) item.suite = suite;
  if (match[3]) item.durationMs = Number(match[3]);
  return item;
};

const parseVitestCases = (lines: string[]) => {
  let suite: string | undefined;
  let last: ITestCase | null = null;
  const cases: ITestCase[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    const nextSuite = vitestSuiteOf(trimmed);
    if (nextSuite) {
      suite = nextSuite;
      last = null;
      continue;
    }
    const item = vitestCaseOf(trimmed, suite);
    if (item) {
      cases.push(item);
      last = item;
      continue;
    }
    if (last && trimmed.startsWith("→ ")) {
      last.error = trimmed.slice(2).trim();
    }
  }
  return cases;
};

const vitestRun = (lines: string[]): ITestRun | null => {
  const summaryLine = lines.find(
    line =>
      /^\s*Tests\s+/.test(line) &&
      /(\d+)\s+(passed|failed|skipped|todo)\b/.test(line),
  );
  if (!summaryLine) return null;
  const counts = countsFrom(summaryLine);
  if (counts.total <= 0) return null;
  const durationLine = lines.find(line => /^\s*Duration\s+/.test(line)) ?? "";
  const durationMs = parseDurationMs(durationLine);
  return {
    framework: "vitest",
    summary: { ...counts, ...(durationMs !== undefined ? { durationMs } : {}) },
    cases: parseVitestCases(lines),
  };
};

const nodeSummaryCounts = (lines: string[], key: string) => {
  const pattern = new RegExp(`^(?:#|ℹ)\\s*${key}\\s+(\\d+(?:\\.\\d+)?)`, "i");
  const line = lines.find(item => pattern.test(item.trim()));
  if (!line) return undefined;
  return Number(pattern.exec(line.trim())?.[1]);
};

const NODE_SPEC_STATUS: Record<string, ITestCaseStatus> = {
  "✔": "passed",
  "✖": "failed",
  "﹣": "skipped",
};

const tapCaseOf = (line: string): ITestCase | null => {
  const match = /^(not ok|ok)\s+\d+\s*-\s*(.+?)(?:\s+#\s*(SKIP|TODO))?$/i.exec(
    line,
  );
  if (!match) return null;
  const status =
    (match[3] ?? "").toUpperCase() === "SKIP"
      ? "skipped"
      : match[1] === "ok"
        ? "passed"
        : "failed";
  return { name: (match[2] ?? "").trim(), status };
};

const specCaseOf = (line: string): ITestCase | null => {
  const match = /^([✔✖﹣])\s+(.+?)(?:\s+\((\d+(?:\.\d+)?)ms\))?$/.exec(line);
  if (!match) return null;
  const duration = match[3] ? Math.round(Number(match[3])) : undefined;
  return {
    name: match[2]?.trim() ?? "",
    status: NODE_SPEC_STATUS[match[1] ?? ""] ?? "failed",
    ...(duration !== undefined ? { durationMs: duration } : {}),
  };
};

const nodeSummary = (lines: string[], total: number): ITestSummary => {
  const duration = nodeSummaryCounts(lines, "duration_ms");
  const summary: ITestSummary = {
    passed: nodeSummaryCounts(lines, "pass") ?? 0,
    failed: nodeSummaryCounts(lines, "fail") ?? 0,
    skipped: nodeSummaryCounts(lines, "skipped") ?? 0,
    total,
  };
  if (duration !== undefined) summary.durationMs = Math.round(duration);
  return summary;
};

const nodeRun = (lines: string[]): ITestRun | null => {
  const total = nodeSummaryCounts(lines, "tests");
  if (total === undefined) return null;
  const cases: ITestCase[] = [];
  for (const line of lines) {
    const item = tapCaseOf(line.trim()) ?? specCaseOf(line.trim());
    if (item) cases.push(item);
  }
  return {
    framework: "node-test",
    summary: nodeSummary(lines, total),
    cases,
  };
};

const PYTEST_STATE: Record<string, ITestCaseStatus> = {
  PASSED: "passed",
  XPASS: "passed",
  SKIPPED: "skipped",
  XFAIL: "skipped",
  FAILED: "failed",
  ERROR: "failed",
};

const pytestVerboseCase = (line: string): ITestCase | null => {
  const match = /^(\S+::\S+)\s+(PASSED|FAILED|SKIPPED|XFAIL|XPASS)\b/.exec(
    line,
  );
  if (!match) return null;
  const name = match[1] ?? "";
  return {
    name,
    status: PYTEST_STATE[match[2] ?? ""] ?? "failed",
  };
};

const pytestFailure = (line: string) => {
  const match = /^(FAILED|ERROR)\s+(\S+::\S+)(?:\s+-\s+(.+))?/.exec(line);
  if (!match) return null;
  return {
    name: match[2] ?? "",
    ...(match[3] ? { error: match[3] } : {}),
  };
};

const applyPytestFailure = (
  map: Map<string, ITestCase>,
  failure: { name: string; error?: string },
) => {
  const previous = map.get(failure.name);
  const error = failure.error ?? previous?.error;
  map.set(failure.name, {
    name: failure.name,
    status: "failed",
    ...(error ? { error } : {}),
  });
};

const parsePytestCases = (lines: string[]) => {
  const byName = new Map<string, ITestCase>();
  for (const line of lines) {
    const verbose = pytestVerboseCase(line.trim());
    if (verbose) byName.set(verbose.name, verbose);
  }
  for (const line of lines) {
    const failure = pytestFailure(line.trim());
    if (failure) applyPytestFailure(byName, failure);
  }
  return [...byName.values()];
};

const PYTEST_SUMMARY_RE =
  /^=+.*\b(passed|failed|skipped|error|xfailed|xpassed)\b.*\bin\s+\d+(?:\.\d+)?s\b.*=+$/;

const pytestRun = (lines: string[]): ITestRun | null => {
  const summaryLine = lines.find(line => PYTEST_SUMMARY_RE.test(line.trim()));
  if (!summaryLine) return null;
  const counts = countsFrom(summaryLine);
  if (counts.total <= 0) return null;
  const durationMatch = /\bin\s+(\d+(?:\.\d+)?)s\b/.exec(summaryLine);
  const durationMs = durationMatch
    ? Math.round(Number(durationMatch[1]) * 1000)
    : undefined;
  return {
    framework: "pytest",
    summary: { ...counts, ...(durationMs !== undefined ? { durationMs } : {}) },
    cases: parsePytestCases(lines),
  };
};

export const parseTestResults = (output: string): ITestRun | null => {
  const normalized = stripAnsi(unwrapSandboxOutput(output));
  const lines = normalized.replaceAll("\r", "").split("\n");
  return vitestRun(lines) ?? nodeRun(lines) ?? pytestRun(lines);
};
