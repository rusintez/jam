import * as React from "react";
import { cn } from "cn";
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleDotIcon,
  CircleIcon,
  XCircleIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

export type ITestStatus = "passed" | "failed" | "skipped" | "running";

export type ITestSummary = {
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  duration?: number;
};

type ITestResultsContextValue = { summary?: ITestSummary };

const TestResultsContext = React.createContext<ITestResultsContextValue>({});

const formatDuration = (ms: number) =>
  ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`;

const statusIcon = (status: ITestStatus) => {
  if (status === "passed") return <CheckCircle2Icon size={14} />;
  if (status === "failed") return <XCircleIcon size={14} />;
  if (status === "running") {
    return <CircleDotIcon className="ai-test-pulse" size={14} />;
  }
  return <CircleIcon size={14} />;
};

export const TestResultsHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("ai-test-header", className)} {...props} />
);

export const TestResultsDuration = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  const { summary } = React.useContext(TestResultsContext);
  if (!summary?.duration) return null;
  return (
    <span className={cn("ai-test-duration", className)} {...props}>
      {children ?? formatDuration(summary.duration)}
    </span>
  );
};

export const TestResultsSummary = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  const { summary } = React.useContext(TestResultsContext);
  if (!summary) return null;
  return (
    <div className={cn("ai-test-summary", className)} {...props}>
      {children ?? (
        <>
          <Badge className="ai-test-badge-passed" variant="secondary">
            <CheckCircle2Icon size={12} />
            {summary.passed} passed
          </Badge>
          {summary.failed > 0 ? (
            <Badge className="ai-test-badge-failed" variant="secondary">
              <XCircleIcon size={12} />
              {summary.failed} failed
            </Badge>
          ) : null}
          {summary.skipped > 0 ? (
            <Badge className="ai-test-badge-skipped" variant="secondary">
              <CircleIcon size={12} />
              {summary.skipped} skipped
            </Badge>
          ) : null}
        </>
      )}
    </div>
  );
};

export const TestResultsProgress = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  const { summary } = React.useContext(TestResultsContext);
  if (!summary || summary.total <= 0) return null;
  const passedPercent = (summary.passed / summary.total) * 100;
  const failedPercent = (summary.failed / summary.total) * 100;
  return (
    <div className={cn("ai-test-progress", className)} {...props}>
      <div className="ai-test-progress-track">
        <div
          className="ai-test-progress-passed"
          style={{ width: `${passedPercent}%` }}
        />
        <div
          className="ai-test-progress-failed"
          style={{ width: `${failedPercent}%` }}
        />
      </div>
      <div className="ai-test-progress-label">
        <span>
          {summary.passed}/{summary.total} tests passed
        </span>
        <span>{passedPercent.toFixed(0)}%</span>
      </div>
    </div>
  );
};

export const TestResultsContent = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("ai-test-content", className)} {...props} />
);

type ITestSuiteContextValue = { name: string; status: ITestStatus };
const TestSuiteContext = React.createContext<ITestSuiteContextValue>({
  name: "",
  status: "passed",
});

export type ITestSuiteProps = React.ComponentProps<typeof Collapsible> & {
  name: string;
  status: ITestStatus;
};

export const TestSuite = ({
  name,
  status,
  className,
  ...props
}: ITestSuiteProps) => {
  const value = React.useMemo(() => ({ name, status }), [name, status]);
  return (
    <TestSuiteContext.Provider value={value}>
      <Collapsible className={cn("ai-test-suite", className)} {...props} />
    </TestSuiteContext.Provider>
  );
};

export const TestSuiteName = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CollapsibleTrigger>) => {
  const { name, status } = React.useContext(TestSuiteContext);
  return (
    <CollapsibleTrigger
      className={cn("ai-test-suite-name", className)}
      {...props}
    >
      <ChevronRightIcon className="ai-test-chevron" size={14} />
      <span className="ai-test-status-icon" data-status={status}>
        {statusIcon(status)}
      </span>
      <span>{children ?? name}</span>
    </CollapsibleTrigger>
  );
};

export const TestSuiteStats = ({
  passed = 0,
  failed = 0,
  skipped = 0,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  passed?: number;
  failed?: number;
  skipped?: number;
}) => (
  <div className={cn("ai-test-suite-stats", className)} {...props}>
    {passed > 0 ? <span data-status="passed">{passed} passed</span> : null}
    {failed > 0 ? <span data-status="failed">{failed} failed</span> : null}
    {skipped > 0 ? <span data-status="skipped">{skipped} skipped</span> : null}
  </div>
);

export const TestSuiteContent = ({
  className,
  ...props
}: React.ComponentProps<typeof CollapsibleContent>) => (
  <CollapsibleContent
    className={cn("ai-test-suite-content", className)}
    {...props}
  />
);

type ITestContextValue = {
  name: string;
  status: ITestStatus;
  duration?: number;
};
const TestContext = React.createContext<ITestContextValue>({
  name: "",
  status: "passed",
});

export const TestStatus = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  const { status } = React.useContext(TestContext);
  return (
    <span
      className={cn("ai-test-status-icon", className)}
      data-status={status}
      {...props}
    >
      {children ?? statusIcon(status)}
    </span>
  );
};

export const TestName = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  const { name } = React.useContext(TestContext);
  return (
    <span className={cn("ai-test-name", className)} {...props}>
      {children ?? name}
    </span>
  );
};

export const TestDuration = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  const { duration } = React.useContext(TestContext);
  if (duration === undefined) return null;
  return (
    <span className={cn("ai-test-time", className)} {...props}>
      {children ?? formatDuration(duration)}
    </span>
  );
};

export type ITestProps = React.HTMLAttributes<HTMLDivElement> & {
  name: string;
  status: ITestStatus;
  duration?: number;
};

export const Test = ({
  name,
  status,
  duration,
  className,
  ...props
}: ITestProps) => {
  const value = React.useMemo(
    () => ({ name, status, duration }),
    [duration, name, status],
  );
  return (
    <TestContext.Provider value={value}>
      <div className={cn("ai-test", className)} {...props}>
        <TestStatus />
        <TestName />
        <TestDuration />
      </div>
    </TestContext.Provider>
  );
};

export const TestError = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("ai-test-error", className)} {...props} />
);

export const TestErrorMessage = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn("ai-test-error-message", className)} {...props} />
);

export const TestErrorStack = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLPreElement>) => (
  <pre className={cn("ai-test-error-stack", className)} {...props} />
);

export type ITestResultsProps = React.HTMLAttributes<HTMLDivElement> & {
  summary?: ITestSummary;
};

export const TestResults = ({
  summary,
  className,
  children,
  ...props
}: ITestResultsProps) => {
  const value = React.useMemo(() => ({ summary }), [summary]);
  return (
    <TestResultsContext.Provider value={value}>
      <div className={cn("ai-test-results", className)} {...props}>
        {children ?? (
          <TestResultsHeader>
            <TestResultsSummary />
            <TestResultsDuration />
          </TestResultsHeader>
        )}
      </div>
    </TestResultsContext.Provider>
  );
};
