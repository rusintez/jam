import * as React from "react";
import {
  Test,
  TestError,
  TestErrorMessage,
  TestResults,
  TestResultsContent,
  TestResultsHeader,
  TestResultsProgress,
  TestResultsSummary,
  TestSuite,
  TestSuiteContent,
  TestSuiteName,
  TestSuiteStats,
} from "@/components/ai-elements/test-results";
import type {
  ITestCase,
  ITestRun as IParsedTestRun,
} from "../engine/test-results";

type ISuiteGroup = {
  name: string;
  cases: ITestCase[];
};

const suitesOf = (cases: readonly ITestCase[]): ISuiteGroup[] => {
  const groups = new Map<string, ITestCase[]>();
  for (const item of cases) {
    const name = item.suite ?? "Tests";
    const list = groups.get(name) ?? [];
    list.push(item);
    groups.set(name, list);
  }
  return [...groups.entries()].map(([name, list]) => ({ name, cases: list }));
};

const statusOfSuite = (cases: readonly ITestCase[]) =>
  cases.some(item => item.status === "failed")
    ? ("failed" as const)
    : cases.some(item => item.status === "running")
      ? ("running" as const)
      : cases.every(item => item.status === "skipped")
        ? ("skipped" as const)
        : ("passed" as const);

function TestCaseRow({ item }: { item: ITestCase }) {
  return (
    <div className="shell-test-case">
      <Test
        name={item.name}
        status={item.status === "running" ? "running" : item.status}
        duration={item.durationMs}
      />
      {item.error ? (
        <TestError>
          <TestErrorMessage>{item.error}</TestErrorMessage>
        </TestError>
      ) : null}
    </div>
  );
}

function TestSuiteGroup({ suite }: { suite: ISuiteGroup }) {
  const passed = suite.cases.filter(item => item.status === "passed").length;
  const failed = suite.cases.filter(item => item.status === "failed").length;
  const skipped = suite.cases.filter(item => item.status === "skipped").length;
  return (
    <TestSuite
      className="shell-test-suite"
      defaultOpen
      name={suite.name}
      status={statusOfSuite(suite.cases)}
    >
      <div className="ai-test-suite-head">
        <TestSuiteName>{suite.name}</TestSuiteName>
        <TestSuiteStats passed={passed} failed={failed} skipped={skipped} />
      </div>
      <TestSuiteContent>
        {suite.cases.map((item, index) => (
          <TestCaseRow key={`${item.name}-${index}`} item={item} />
        ))}
      </TestSuiteContent>
    </TestSuite>
  );
}

export function TestResultsCard({ run }: { run: IParsedTestRun }) {
  const suites = React.useMemo(() => suitesOf(run.cases), [run.cases]);
  const summary = {
    passed: run.summary.passed,
    failed: run.summary.failed,
    skipped: run.summary.skipped,
    total: run.summary.total,
    duration: run.summary.durationMs,
  };
  return (
    <TestResults className="shell-test-results" summary={summary}>
      <TestResultsHeader>
        <TestResultsSummary />
        <span className="shell-test-framework">{run.framework}</span>
      </TestResultsHeader>
      <TestResultsContent>
        <TestResultsProgress />
        {suites.map(suite => (
          <TestSuiteGroup key={suite.name} suite={suite} />
        ))}
      </TestResultsContent>
    </TestResults>
  );
}
