export const orDefault = <T>(value: T | null | undefined, fallback: T): T =>
  value ?? fallback;

export const firstText = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
};
