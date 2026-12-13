import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import { board } from "../board";

type BoardState = StateOf<typeof board, "root">;

export function imageDimensions(src: string) {
  return new Promise<{ width: number; height: number }>(resolve => {
    const image = new Image();
    image.addEventListener("load", () =>
      resolve({
        width: image.naturalWidth || 320,
        height: image.naturalHeight || 240,
      }),
    );
    image.addEventListener("error", () => resolve({ width: 320, height: 240 }));
    image.src = src;
  });
}

export function AlignmentGuides({ guides }: { guides: BoardState["guides"] }) {
  if (!guides || (guides.x === null && guides.y === null)) return null;
  return (
    <>
      {guides.x !== null ? (
        <div
          className="board-guide board-guide--vertical"
          style={{ left: guides.x }}
        />
      ) : null}
      {guides.y !== null ? (
        <div
          className="board-guide board-guide--horizontal"
          style={{ top: guides.y }}
        />
      ) : null}
    </>
  );
}

type GridPaint = {
  a: HTMLDivElement | null;
  b: HTMLDivElement | null;
  active: React.RefObject<number>;
  lastStep: React.RefObject<number>;
  initialized: React.RefObject<boolean>;
  x: number;
  y: number;
  step: number;
  zoom: number;
};

const paintGrid = ({
  a,
  b,
  active,
  lastStep,
  initialized,
  x,
  y,
  step,
  zoom,
}: GridPaint) => {
  if (!a || !b) return;
  const current = active.current === 0 ? a : b;
  const next = active.current === 0 ? b : a;
  const position = `${x}px ${y}px`;
  const size = `${step * zoom}px ${step * zoom}px`;
  if (!initialized.current) {
    current.style.backgroundPosition = position;
    current.style.backgroundSize = size;
    current.style.opacity = "1";
    next.style.opacity = "0";
    initialized.current = true;
    return;
  }
  if (lastStep.current !== step) {
    next.style.backgroundPosition = position;
    next.style.backgroundSize = size;
    next.style.transition = "none";
    next.style.opacity = "0";
    void next.offsetWidth;
    next.style.transition = "opacity 190ms ease";
    next.style.opacity = "1";
    current.style.transition = "opacity 190ms ease";
    current.style.opacity = "0";
    active.current = 1 - active.current;
    lastStep.current = step;
    return;
  }
  current.style.backgroundPosition = position;
  current.style.backgroundSize = size;
  current.style.opacity = "1";
};

export function AdaptiveGrid({
  zoom,
  x,
  y,
  step,
}: {
  zoom: number;
  x: number;
  y: number;
  step: number;
}) {
  const first = React.useRef<HTMLDivElement>(null);
  const second = React.useRef<HTMLDivElement>(null);
  const active = React.useRef(0);
  const lastStep = React.useRef(step);
  const initialized = React.useRef(false);

  React.useLayoutEffect(() => {
    paintGrid({
      a: first.current,
      b: second.current,
      active,
      lastStep,
      initialized,
      x,
      y,
      step,
      zoom,
    });
  }, [step, zoom, x, y]);

  return (
    <>
      <div ref={first} className="board-grid" aria-hidden="true" />
      <div ref={second} className="board-grid" aria-hidden="true" />
    </>
  );
}
