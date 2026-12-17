import type { IArtifactSummary } from "@uikit/shell-api/contracts";

export const filterDriveArtifacts = (
  artifacts: readonly IArtifactSummary[],
  input: { kind: string; query: string },
) => {
  const needle = input.query.trim().toLowerCase();
  return artifacts.filter(item => {
    if (input.kind !== "all" && item.kind !== input.kind) return false;
    if (!needle) return true;
    return `${item.title} ${item.threadTitle} ${item.creatorName}`
      .toLowerCase()
      .includes(needle);
  });
};
