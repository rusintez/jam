import * as React from "react";
import {
  moveProjectId,
  reorderProjectIds,
  type IProjectDropPosition,
} from "../../engine/project-order";

export type IProjectDropTarget = {
  projectId: string;
  position: IProjectDropPosition;
};

export type IProjectReorderControls = {
  canReorder: boolean;
  draggingId: string | null;
  dropTarget: IProjectDropTarget | null;
  onDragStart: (
    projectId: string,
    event: React.PointerEvent<HTMLElement>,
  ) => void;
  onMove: (projectId: string, direction: -1 | 1) => void;
};

type IProjectDragOptions = {
  enabled: boolean;
  projectIds: readonly string[];
  onReorder: (projectIds: string[]) => void;
};

type IUpdateDropState = {
  active: string | null;
  ids: readonly string[];
  previous: IProjectDropTarget | null;
  apply: (target: IProjectDropTarget | null) => void;
};

const dropTargetAt = (y: number): IProjectDropTarget | null => {
  const groups = Array.from(
    document.querySelectorAll<HTMLElement>(".shell-projects [data-project-id]"),
  );
  if (groups.length === 0) return null;
  for (const group of groups) {
    const projectId = group.dataset.projectId;
    if (!projectId) continue;
    const rect = group.getBoundingClientRect();
    if (y < rect.top + rect.height / 2) {
      return { projectId, position: "before" };
    }
  }
  const projectId = groups[groups.length - 1]?.dataset.projectId;
  return projectId ? { projectId, position: "after" } : null;
};

const sameTarget = (
  left: IProjectDropTarget | null,
  right: IProjectDropTarget | null,
) => left?.projectId === right?.projectId && left?.position === right?.position;

const orderChanged = (next: readonly string[], current: readonly string[]) =>
  next.length !== current.length ||
  next.some((id, index) => id !== current[index]);

const reorderedOrder = (
  ids: readonly string[],
  active: string,
  target: IProjectDropTarget,
) => {
  const ordered = reorderProjectIds(
    ids,
    active,
    target.projectId,
    target.position,
  );
  return orderChanged(ordered, ids) ? ordered : null;
};

const updateDropTarget = (y: number, state: IUpdateDropState) => {
  const next = state.active ? dropTargetAt(y) : null;
  const ordered =
    state.active && next ? reorderedOrder(state.ids, state.active, next) : null;
  const target = ordered ? next : null;
  if (sameTarget(state.previous, target)) return;
  state.apply(target);
};

const bindDragEvents = (
  update: (event: PointerEvent) => void,
  finish: (commit: boolean) => void,
) => {
  const onPointerUp = () => finish(true);
  const onPointerCancel = () => finish(false);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") finish(false);
  };
  window.addEventListener("pointermove", update);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("keydown", onKeyDown);
  return () => {
    window.removeEventListener("pointermove", update);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("keydown", onKeyDown);
  };
};

type IRef<T> = { current: T };

type IDragRuntime = {
  draggingRef: IRef<string | null>;
  dropRef: IRef<IProjectDropTarget | null>;
  idsRef: IRef<readonly string[]>;
  onReorderRef: IRef<(projectIds: string[]) => void>;
  setDraggingId: (id: string | null) => void;
  setDropTarget: (target: IProjectDropTarget | null) => void;
};

const startDragSession = (runtime: IDragRuntime) => {
  const update = (event: PointerEvent) =>
    updateDropTarget(event.clientY, {
      active: runtime.draggingRef.current,
      ids: runtime.idsRef.current,
      previous: runtime.dropRef.current,
      apply: target => {
        runtime.dropRef.current = target;
        runtime.setDropTarget(target);
      },
    });
  const finish = (commit: boolean) => {
    const active = runtime.draggingRef.current;
    const target = runtime.dropRef.current;
    const ordered =
      commit && active && target
        ? reorderedOrder(runtime.idsRef.current, active, target)
        : null;
    runtime.draggingRef.current = null;
    runtime.dropRef.current = null;
    runtime.setDraggingId(null);
    runtime.setDropTarget(null);
    if (ordered) runtime.onReorderRef.current(ordered);
  };
  return bindDragEvents(update, finish);
};

const useDragSession = (draggingId: string | null, runtime: IDragRuntime) => {
  const {
    draggingRef,
    dropRef,
    idsRef,
    onReorderRef,
    setDraggingId,
    setDropTarget,
  } = runtime;
  React.useEffect(() => {
    if (!draggingId) return;
    document.body.classList.add("shell-project-reordering");
    const unbind = startDragSession({
      draggingRef,
      dropRef,
      idsRef,
      onReorderRef,
      setDraggingId,
      setDropTarget,
    });
    return () => {
      document.body.classList.remove("shell-project-reordering");
      unbind();
    };
  }, [
    draggingId,
    draggingRef,
    dropRef,
    idsRef,
    onReorderRef,
    setDraggingId,
    setDropTarget,
  ]);
};

export const useProjectDrag = ({
  enabled,
  projectIds,
  onReorder,
}: IProjectDragOptions) => {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<IProjectDropTarget | null>(
    null,
  );
  const draggingRef = React.useRef<string | null>(null);
  const dropRef = React.useRef<IProjectDropTarget | null>(null);
  const idsRef = React.useRef(projectIds);
  const onReorderRef = React.useRef(onReorder);

  React.useEffect(() => {
    idsRef.current = projectIds;
  }, [projectIds]);

  React.useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  const start = React.useCallback(
    (projectId: string, event: React.PointerEvent<HTMLElement>) => {
      if (!enabled || event.button !== 0) return;
      event.preventDefault();
      draggingRef.current = projectId;
      dropRef.current = null;
      setDraggingId(projectId);
      setDropTarget(null);
    },
    [enabled],
  );

  useDragSession(draggingId, {
    draggingRef,
    dropRef,
    idsRef,
    onReorderRef,
    setDraggingId,
    setDropTarget,
  });

  return { draggingId, dropTarget, start };
};

export const useProjectReorder = (
  projectIds: readonly string[],
  canReorder: boolean,
  onReorder: (projectIds: string[]) => void,
): IProjectReorderControls => {
  const drag = useProjectDrag({ enabled: canReorder, projectIds, onReorder });
  return {
    canReorder,
    draggingId: drag.draggingId,
    dropTarget: drag.dropTarget,
    onDragStart: drag.start,
    onMove: (projectId, direction) =>
      onReorder(moveProjectId(projectIds, projectId, direction)),
  };
};
