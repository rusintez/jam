export function toolInputText(input: unknown): string {
  if (input === undefined) return "";
  if (typeof input === "string") return input.slice(0, 4_000);
  const text = JSON.stringify(input, null, 2);
  return text === undefined ? "" : text.slice(0, 4_000);
}
