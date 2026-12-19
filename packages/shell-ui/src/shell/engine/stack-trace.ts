export type IStackFrame = {
  raw: string;
  functionName: string | null;
  filePath: string | null;
  lineNumber: number | null;
  columnNumber: number | null;
  isInternal: boolean;
};

export type IParsedStackTrace = {
  errorType: string | null;
  errorMessage: string;
  frames: IStackFrame[];
  raw: string;
};

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const V8_FRAME_PARENS = /^at\s+(.+?)\s+\((.+):(\d+):(\d+)\)$/;
const V8_FRAME_PLAIN = /^at\s+(.+):(\d+):(\d+)$/;
const PYTHON_FRAME = /^\s*File "([^"]+)", line (\d+)(?:, in (.+))?$/;
const ERROR_LINE =
  /^([A-Za-z_$][\w$]*(?:Error|Exception|Exit|Interrupt)|Error|Exception):\s*(.*)$/;

const internalPath = (path: string) =>
  path.includes("node_modules") ||
  path.startsWith("node:") ||
  path.includes("internal/") ||
  path.includes("site-packages") ||
  path.includes("dist-packages") ||
  path === "<anonymous>";

const numberOrNull = (value: string | undefined) => {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

const v8Frame = (line: string): IStackFrame | null => {
  const trimmed = line.trim();
  const withParens = V8_FRAME_PARENS.exec(trimmed);
  if (withParens) {
    const filePath = withParens[2] ?? null;
    return {
      raw: trimmed,
      functionName: withParens[1] ?? null,
      filePath,
      lineNumber: numberOrNull(withParens[3]),
      columnNumber: numberOrNull(withParens[4]),
      isInternal: filePath ? internalPath(filePath) : false,
    };
  }
  const plain = V8_FRAME_PLAIN.exec(trimmed);
  if (plain) {
    const filePath = plain[1] ?? null;
    return {
      raw: trimmed,
      functionName: null,
      filePath,
      lineNumber: numberOrNull(plain[2]),
      columnNumber: numberOrNull(plain[3]),
      isInternal: filePath ? internalPath(filePath) : false,
    };
  }
  return null;
};

const pythonFrame = (line: string): IStackFrame | null => {
  const match = PYTHON_FRAME.exec(line);
  if (!match) return null;
  const filePath = match[1] ?? null;
  return {
    raw: line.trim(),
    functionName: match[3]?.trim() || null,
    filePath,
    lineNumber: numberOrNull(match[2]),
    columnNumber: null,
    isInternal: filePath ? internalPath(filePath) : false,
  };
};

const errorParts = (line: string) => {
  const match = ERROR_LINE.exec(line);
  if (!match) return null;
  return { type: match[1] ?? null, message: match[2] ?? "" };
};

export const unwrapSandboxOutput = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return trimmed;
  try {
    const parsed = JSON.parse(trimmed) as {
      stdout?: unknown;
      stderr?: unknown;
    };
    if (
      typeof parsed.stdout !== "string" &&
      typeof parsed.stderr !== "string"
    ) {
      return trimmed;
    }
    return [parsed.stdout, parsed.stderr]
      .filter((part): part is string => typeof part === "string")
      .join("\n")
      .trim();
  } catch {
    return trimmed;
  }
};

const scanTrace = (lines: string[]) => {
  const frames: IStackFrame[] = [];
  let errorType: string | null = null;
  let errorMessage = "";
  for (const line of lines) {
    const frame = v8Frame(line) ?? pythonFrame(line);
    if (frame) {
      frames.push(frame);
      continue;
    }
    const trimmed = line.trim();
    const parts = trimmed.startsWith("Traceback") ? null : errorParts(trimmed);
    if (parts) {
      errorType = parts.type;
      errorMessage = parts.message;
    }
  }
  return { errorType, errorMessage, frames };
};

export const parseStackTrace = (input: string): IParsedStackTrace | null => {
  const raw = unwrapSandboxOutput(input).replace(ANSI, "");
  const lines = raw.split("\n");
  const { errorType, errorMessage, frames } = scanTrace(lines);
  if (frames.length === 0) return null;
  const message =
    errorType || errorMessage
      ? errorMessage
      : (lines.find(line => line.trim() && !v8Frame(line))?.trim() ??
        "Stack trace");
  return { errorType, errorMessage: message, frames, raw };
};
