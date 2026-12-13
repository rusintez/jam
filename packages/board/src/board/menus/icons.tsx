import * as React from "react";
import type { ConnectorCap } from "../model";

export const CommandColorDot = ({
  background,
  border,
}: {
  background: string;
  border?: string;
}) => (
  <span
    className="board-command-color"
    style={{ background, borderColor: border }}
  />
);

export function CapIcon({
  cap,
  side,
}: {
  cap: ConnectorCap;
  side: "start" | "end";
}) {
  const start = side === "start";
  return (
    <svg viewBox="0 0 20 16" aria-hidden="true" focusable="false">
      <line
        x1="4"
        y1="8"
        x2="16"
        y2="8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {cap === "arrow" ? (
        <path
          d={
            start
              ? "M1.25 8 L6.75 4.5 L6.75 11.5 Z"
              : "M18.75 8 L13.25 4.5 L13.25 11.5 Z"
          }
          fill="currentColor"
        />
      ) : null}
      {cap === "circle" ? (
        <circle cx={start ? 4 : 16} cy="8" r="2.6" fill="currentColor" />
      ) : null}
      {cap === "diamond" ? (
        <path
          d={
            start
              ? "M0.7 8 L4 4.8 L7.3 8 L4 11.2 Z"
              : "M19.3 8 L16 4.8 L12.7 8 L16 11.2 Z"
          }
          fill="currentColor"
        />
      ) : null}
    </svg>
  );
}

export function LineStyleIcon({ dashed }: { dashed: boolean }) {
  return (
    <svg viewBox="0 0 20 16" aria-hidden="true" focusable="false">
      {dashed ? (
        <path
          d="M3 8h3.5 M9.5 8h3.5 M16 8h1"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <line
          x1="3"
          y1="8"
          x2="17"
          y2="8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
