export const conflictResponse = (
  request: Request,
  current?: { rev: number },
) => {
  const expected = request.headers.get("if-match");
  if (expected === null) return null;
  if (Number(expected) === (current?.rev ?? 0)) return null;
  return Response.json(
    { error: "Snapshot conflict", rev: current?.rev ?? 0 },
    { status: 409 },
  );
};
