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

const ARM_DELAY_MS = 180;
const DRAG_THRESHOLD_PX = 4;
const DRAGGING_CLASS = "shell-project-reordering";

type IDragSession = {
  projectId: string;
  pointerId: number;
  startY: number;
  armed: boolean;
  active: boolean;
  target: IProjectDropTarget | null;
  timer: number | null;
};

type IControllerOptions = {
  getIds: () => readonly string[];
  onReorder: (projectIds: string[]) => void;
  onActive: (projectId: string | null) => void;
  onTarget: (target: IProjectDropTarget | null) => void;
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

const isMenuTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest("[data-sidebar-row-menu], .shell-project-menu") !== null;

const swallowClickEvent = (event: MouseEvent) => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

const swallowClick = () => {
  window.addEventListener("click", swallowClickEvent, {
    capture: true,
    once: true,
  });
  window.setTimeout(
    () =>
      window.removeEventListener("click", swallowClickEvent, {
        capture: true,
      }),
    0,
  );
};

class ProjectDragController {
  private session: IDragSession | null = null;

  constructor(private readonly options: IControllerOptions) {}

  start(projectId: string, event: React.PointerEvent<HTMLElement>) {
    if (this.session || event.button !== 0 || isMenuTarget(event.target)) {
      return;
    }
    this.session = {
      projectId,
      pointerId: event.pointerId,
      startY: event.clientY,
      armed: false,
      active: false,
      target: null,
      timer: null,
    };
    window.addEventListener("pointermove", this.handleMove, { passive: false });
    window.addEventListener("pointerup", this.handleUp);
    window.addEventListener("pointercancel", this.handleCancel);
    window.addEventListener("keydown", this.handleKeyDown);
    this.session.timer = window.setTimeout(() => this.arm(), ARM_DELAY_MS);
  }

  cancel() {
    this.stop();
  }

  private arm() {
    if (!this.session || this.session.armed) return;
    this.session.armed = true;
    this.clearTimer();
    document.body.classList.add(DRAGGING_CLASS);
  }

  private activate() {
    if (!this.session) return;
    this.arm();
    if (this.session.active) return;
    this.session.active = true;
    this.options.onActive(this.session.projectId);
  }

  private applyTarget(target: IProjectDropTarget | null) {
    if (sameTarget(this.session?.target ?? null, target)) return;
    if (this.session) this.session.target = target;
    this.options.onTarget(target);
  }

  private handleMove = (event: PointerEvent) => {
    const session = this.session;
    if (!session || event.pointerId !== session.pointerId) return;
    if (!session.active) {
      if (Math.abs(event.clientY - session.startY) < DRAG_THRESHOLD_PX) {
        return;
      }
      this.activate();
    }
    event.preventDefault();
    const next = dropTargetAt(event.clientY);
    const ordered = next
      ? reorderedOrder(this.options.getIds(), session.projectId, next)
      : null;
    this.applyTarget(ordered ? next : null);
  };

  private handleUp = (event: PointerEvent) => {
    const session = this.session;
    if (!session || event.pointerId !== session.pointerId) return;
    const wasDrag = session.armed || session.active;
    const ordered =
      session.active && session.target
        ? reorderedOrder(
            this.options.getIds(),
            session.projectId,
            session.target,
          )
        : null;
    this.stop();
    if (ordered) this.options.onReorder(ordered);
    if (wasDrag) swallowClick();
  };

  private handleCancel = (event: PointerEvent) => {
    if (this.session && event.pointerId === this.session.pointerId) {
      this.stop();
    }
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    const wasDrag = this.session?.armed ?? false;
    this.stop();
    if (wasDrag) swallowClick();
  };

  private stop() {
    const session = this.session;
    if (!session) return;
    this.clearTimer();
    window.removeEventListener("pointermove", this.handleMove);
    window.removeEventListener("pointerup", this.handleUp);
    window.removeEventListener("pointercancel", this.handleCancel);
    window.removeEventListener("keydown", this.handleKeyDown);
    document.body.classList.remove(DRAGGING_CLASS);
    this.session = null;
    this.options.onActive(null);
    this.options.onTarget(null);
  }

  private clearTimer() {
    if (this.session?.timer) window.clearTimeout(this.session.timer);
    if (this.session) this.session.timer = null;
  }
}

export const useProjectDrag = ({
  enabled,
  projectIds,
  onReorder,
}: IProjectDragOptions) => {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<IProjectDropTarget | null>(
    null,
  );
  const idsRef = React.useRef(projectIds);
  const onReorderRef = React.useRef(onReorder);
  React.useEffect(() => {
    idsRef.current = projectIds;
  }, [projectIds]);
  React.useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);
  const controllerRef = React.useRef<ProjectDragController | null>(null);
  React.useEffect(() => {
    const controller = new ProjectDragController({
      getIds: () => idsRef.current,
      onReorder: projectIdsValue => onReorderRef.current(projectIdsValue),
      onActive: setDraggingId,
      onTarget: setDropTarget,
    });
    controllerRef.current = controller;
    return () => {
      controller.cancel();
      controllerRef.current = null;
    };
  }, []);
  const start = React.useCallback(
    (projectId: string, event: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      controllerRef.current?.start(projectId, event);
    },
    [enabled],
  );
  return { draggingId, dropTarget, start };
};

export const useProjectReorder = (
  projectIds: readonly string[],
  canReorder: boolean,
  onReorder: (projectIds: string[]) => void,
): IProjectReorderControls => {
  const drag = useProjectDrag({ enabled: canReorder, projectIds, onReorder });
  return {
    draggingId: drag.draggingId,
    dropTarget: drag.dropTarget,
    onDragStart: drag.start,
    onMove: (projectId, direction) =>
      onReorder(moveProjectId(projectIds, projectId, direction)),
  };
};
