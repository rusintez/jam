export function timeoutSignal(ms: number): AbortSignal | undefined {
  const timeout = (
    AbortSignal as typeof AbortSignal & {
      timeout?: (milliseconds: number) => AbortSignal;
    }
  ).timeout;
  return typeof timeout === "function" ? timeout(ms) : undefined;
}
