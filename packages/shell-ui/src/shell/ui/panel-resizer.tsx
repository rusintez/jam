import * as React from "react";

type IDragState = { startX: number; startWidth: number };

type IVerticalDragState = { startY: number; startHeight: number };

type IBottomPanelResizerProps = {
  height: number;
  min: number;
  max: number;
  label: string;
  className?: string;
  onResize: (height: number) => void;
  clamp: (height: number) => number;
};

type IPanelResizerProps = {
  width: number;
  min: number;
  max: number;
  side: "left" | "right";
  label: string;
  className: string;
  onResize: (width: number) => void;
  clamp: (width: number) => number;
};

const resizeWithKey = (
  event: React.KeyboardEvent<HTMLDivElement>,
  props: IPanelResizerProps,
) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const grows =
    props.side === "left"
      ? event.key === "ArrowRight"
      : event.key === "ArrowLeft";
  props.onResize(props.clamp(props.width + (grows ? 16 : -16)));
};

export function BottomPanelResizer(props: IBottomPanelResizerProps) {
  const drag = React.useRef<IVerticalDragState | null>(null);
  const resizeWithArrow = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const delta = event.key === "ArrowUp" ? 16 : -16;
    props.onResize(props.clamp(props.height + delta));
  };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, startHeight: props.height };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const next =
      drag.current.startHeight + (drag.current.startY - event.clientY);
    props.onResize(props.clamp(next));
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  return (
    <div
      className={`shell-panel-resizer shell-bottom-panel-resizer ${props.className ?? ""}`}
      role="separator"
      aria-orientation="horizontal"
      aria-label={props.label}
      aria-valuemin={props.min}
      aria-valuemax={props.max}
      aria-valuenow={props.height}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={resizeWithArrow}
    />
  );
}

export function PanelResizer(props: IPanelResizerProps) {
  const drag = React.useRef<IDragState | null>(null);
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: props.width };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const delta = event.clientX - drag.current.startX;
    const next =
      drag.current.startWidth + (props.side === "left" ? delta : -delta);
    props.onResize(props.clamp(next));
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  return (
    <div
      className={`shell-panel-resizer ${props.className}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      aria-valuemin={props.min}
      aria-valuemax={props.max}
      aria-valuenow={props.width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={event => resizeWithKey(event, props)}
    />
  );
}
