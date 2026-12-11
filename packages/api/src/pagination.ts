export function parsePageQuery(url: URL) {
  const beforeValue = Number(url.searchParams.get("before") ?? 0);
  const before =
    Number.isFinite(beforeValue) && beforeValue > 0
      ? Math.trunc(beforeValue)
      : undefined;
  const limitValue = Number(url.searchParams.get("limit") ?? 30);
  const limit = Number.isFinite(limitValue)
    ? Math.min(100, Math.max(1, Math.trunc(limitValue)))
    : 30;
  return { before, limit };
}
