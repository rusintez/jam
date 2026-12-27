export type IProjectDropPosition = "before" | "after";

export const reorderProjectIds = (
  ids: readonly string[],
  activeId: string,
  targetId: string,
  position: IProjectDropPosition,
): string[] => {
  if (activeId === targetId) return [...ids];
  if (!ids.includes(activeId) || !ids.includes(targetId)) return [...ids];
  const withoutActive = ids.filter(id => id !== activeId);
  const targetIndex = withoutActive.indexOf(targetId);
  withoutActive.splice(
    position === "before" ? targetIndex : targetIndex + 1,
    0,
    activeId,
  );
  return withoutActive;
};

export const moveProjectId = (
  ids: readonly string[],
  activeId: string,
  direction: -1 | 1,
): string[] => {
  const index = ids.indexOf(activeId);
  if (index < 0) return [...ids];
  const next = index + direction;
  if (next < 0 || next >= ids.length) return [...ids];
  const reordered = [...ids];
  reordered[index] = reordered[next] as string;
  reordered[next] = activeId;
  return reordered;
};

export const applyProjectOrder = <T extends { id: string }>(
  projects: readonly T[],
  projectIds: readonly string[],
): T[] => {
  const byId = new Map(projects.map(project => [project.id, project]));
  const ordered: T[] = [];
  for (const id of projectIds) {
    const project = byId.get(id);
    if (!project) continue;
    ordered.push(project);
    byId.delete(id);
  }
  for (const project of projects) {
    if (byId.has(project.id)) ordered.push(project);
  }
  return ordered;
};

export const sameProjectOrder = (
  projects: readonly { id: string }[],
  projectIds: readonly string[],
) =>
  projects.length === projectIds.length &&
  projects.every((project, index) => project.id === projectIds[index]);
