import type {
  IEvalExpectation,
  IEvalScenario,
  IEvalToolCall,
  IEvalTrace,
} from "./types";

const callsNamed = (trace: IEvalTrace, name: string) =>
  trace.toolCalls.filter(call => call.name === name);

const missingTools = (trace: IEvalTrace, expected: readonly string[]) =>
  expected
    .filter(name => callsNamed(trace, name).length === 0)
    .map(name => `expected tool "${name}" to be called`);

const calledNames = (trace: IEvalTrace) =>
  trace.toolCalls.map(call => call.name);

const forbiddenCalls = (trace: IEvalTrace, forbidden: readonly string[]) =>
  forbidden
    .filter(name => callsNamed(trace, name).length > 0)
    .map(name => `tool "${name}" must not be called`);

const sequenceFailures = (trace: IEvalTrace, sequence: readonly string[]) => {
  const names = calledNames(trace);
  let position = 0;
  for (const expected of sequence) {
    const found = names.indexOf(expected, position);
    if (found < 0) {
      return [
        `expected tool sequence ${sequence.join(" -> ")}; called ${names.join(", ") || "none"}`,
      ];
    }
    position = found + 1;
  }
  return [];
};

const argFailures = (
  trace: IEvalTrace,
  predicates: Readonly<
    Record<string, (args: Record<string, unknown>) => boolean>
  >,
) =>
  Object.entries(predicates).flatMap(([name, predicate]) => {
    const calls = callsNamed(trace, name);
    if (!calls.length) return [];
    return calls.some(call => predicate(call.args))
      ? []
      : [`tool "${name}" was called without matching arguments`];
  });

const skillFailures = (trace: IEvalTrace, skill: string) => {
  const activated = callsNamed(trace, "activate_skill").some(
    call => call.args.name === skill,
  );
  return activated ? [] : [`expected activate_skill("${skill}") to be called`];
};

const editActions = (trace: IEvalTrace): Record<string, unknown>[] =>
  callsNamed(trace, "edit_board").flatMap(call => {
    const actions = call.args.actions;
    return Array.isArray(actions)
      ? actions.filter(
          (action): action is Record<string, unknown> =>
            !!action && typeof action === "object",
        )
      : [];
  });

const actionFailures = (
  actions: Record<string, unknown>[],
  expected: NonNullable<IEvalExpectation["actions"]>,
  source: string,
) =>
  expected.flatMap(expectation => {
    const matching = actions.filter(
      action =>
        action.type === expectation.type &&
        (!expectation.where || expectation.where(action)),
    );
    if (matching.length) return [];
    const found = actions.map(action => String(action.type)).join(", ");
    return [
      `expected ${source} action "${expectation.type}"; got ${found || "none"}`,
    ];
  });

const imageActionRecords = (trace: IEvalTrace): Record<string, unknown>[] =>
  trace.imageActions.map(action => ({ ...action }));

const toolErrorFailures = (trace: IEvalTrace) =>
  trace.toolCalls
    .filter(call => call.isError)
    .map(call => `tool "${call.name}" returned an error: ${call.result ?? ""}`);

const expectedToolErrorFailures = (
  trace: IEvalTrace,
  names: readonly string[],
) =>
  names
    .filter(
      name => !callsNamed(trace, name).some(call => call.isError === true),
    )
    .map(name => `expected tool "${name}" to return an error`);

const toolExpectationFailures = (
  expected: IEvalExpectation,
  trace: IEvalTrace,
) => [
  ...(expected.noTools && trace.toolCalls.length
    ? [`expected no tool calls; called ${calledNames(trace).join(", ")}`]
    : []),
  ...(expected.tools ? missingTools(trace, expected.tools) : []),
  ...(expected.forbiddenTools
    ? forbiddenCalls(trace, expected.forbiddenTools)
    : []),
  ...(expected.toolSequence
    ? sequenceFailures(trace, expected.toolSequence)
    : []),
  ...(expected.toolArgs ? argFailures(trace, expected.toolArgs) : []),
  ...(expected.toolErrors
    ? expectedToolErrorFailures(trace, expected.toolErrors)
    : []),
];

const actionExpectationFailures = (
  expected: IEvalExpectation,
  trace: IEvalTrace,
) => [
  ...(expected.actions
    ? actionFailures(editActions(trace), expected.actions, "edit_board")
    : []),
  ...(expected.imageActions
    ? actionFailures(imageActionRecords(trace), expected.imageActions, "image")
    : []),
  ...(expected.noImageActions && trace.imageActions.length
    ? [
        `expected no image actions; got ${trace.imageActions.map(action => action.type).join(", ")}`,
      ]
    : []),
];

const behaviorExpectationFailures = (
  expected: IEvalExpectation,
  trace: IEvalTrace,
) => [
  ...(expected.skill ? skillFailures(trace, expected.skill) : []),
  ...actionExpectationFailures(expected, trace),
  ...(expected.noToolErrors ? toolErrorFailures(trace) : []),
  ...(expected.finalText && !expected.finalText.test(trace.finalText)
    ? [`final text did not match ${expected.finalText}`]
    : []),
];

export const evaluateExpectations = (
  expected: IEvalExpectation,
  trace: IEvalTrace,
): string[] => [
  ...toolExpectationFailures(expected, trace),
  ...behaviorExpectationFailures(expected, trace),
];

const summarizeCall = (call: IEvalToolCall) => {
  const args = JSON.stringify(call.args);
  const compact = args.length > 240 ? `${args.slice(0, 240)}...` : args;
  return `${call.name}${compact === "{}" ? "" : `(${compact})`}`;
};

export const formatTrace = (trace: IEvalTrace) => {
  const lines = [
    `status: ${trace.status}${trace.reason ? ` (${trace.reason})` : ""}`,
    ...(trace.failureDetail ? [`failure: ${trace.failureDetail}`] : []),
    `tools: ${trace.toolCalls.map(summarizeCall).join(" -> ") || "none"}`,
    `final: ${trace.finalText.slice(0, 500)}`,
  ];
  if (trace.usage) {
    lines.push(
      `usage: in=${trace.usage.inputTokens} out=${trace.usage.outputTokens} cost=$${trace.usage.cost.toFixed(4)}`,
    );
  }
  return lines.join("\n");
};

export const formatScenarioLabel = (scenario: IEvalScenario) =>
  `${scenario.category}/${scenario.id}`;
