const clip = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : value;

export type IAgentEventData = Record<string, unknown>;

const compactInput = (input: unknown) => {
  if (input === undefined) return input;
  const text = JSON.stringify(input);
  return text.length > 2_000 ? `${text.slice(0, 2_000)}…` : input;
};

const compactKind = (kind: string, value: IAgentEventData) => {
  if (kind === "tool") {
    return {
      ...value,
      input: compactInput(value.input),
      output: clip(value.output, 1_200),
    };
  }
  if (kind === "reasoning") {
    return { ...value, text: clip(value.text, 2_000) };
  }
  if (kind === "subagent") {
    return { ...value, result: clip(value.result, 1_200) };
  }
  if (kind === "delta") {
    return {
      ...value,
      text: clip(value.text, 4_000),
      thinking: clip(value.thinking, 2_000),
    };
  }
  return value;
};

export function compactEventData(
  kind: string,
  data: unknown,
  mode: "history" | "live" = "history",
) {
  if (!data || typeof data !== "object") return data;
  const value = data as IAgentEventData;
  if (kind === "delta" && mode === "live") return value;
  return compactKind(kind, value);
}

export function eventPayload(kind: string, data: unknown) {
  const raw = JSON.stringify(compactEventData(kind, data));
  return raw.length > 20_000
    ? JSON.stringify({ truncated: raw.slice(0, 19_900) })
    : raw;
}
