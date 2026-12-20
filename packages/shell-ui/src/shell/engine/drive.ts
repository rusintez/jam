import type {
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";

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

export const filterDriveBoards = (
  boards: readonly IBoardSummary[],
  input: { kind: string; query: string },
) => {
  if (input.kind !== "all" && input.kind !== "board") return [];
  const needle = input.query.trim().toLowerCase();
  if (!needle) return [...boards];
  return boards.filter(board => board.title.toLowerCase().includes(needle));
};
