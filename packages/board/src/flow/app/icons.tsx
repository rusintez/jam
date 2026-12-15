import * as React from "react";
import type { EdgeStyle, NodeKind } from "./types";

export const KIND_BLURB: Record<NodeKind, string> = {
  trigger: "Starts the flow",
  tool: "Calls something",
  agent: "Thinks with a model",
  human: "Waits for a person",
  output: "Saves the result",
};

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const NODE_ICON: Record<NodeKind, React.ReactNode> = {
  trigger: (
    <Icon>
      <path d="M9.2 1.5 3.5 9h3.6l-.9 5.5L12 7H8.2l1-5.5Z" />
    </Icon>
  ),
  tool: (
    <Icon>
      <path d="m4 4.5 3 3-3 3" />
      <path d="M8.5 10.5H12" />
    </Icon>
  ),
  agent: (
    <Icon>
      <path d="M8 1.8 9.3 5.4 12.9 6.7 9.3 8 8 11.6 6.7 8 3.1 6.7 6.7 5.4 8 1.8Z" />
      <path d="m12.4 10.4.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5.5-1.4Z" />
    </Icon>
  ),
  human: (
    <Icon>
      <circle cx="8" cy="5.4" r="2.5" />
      <path d="M3.4 13.2a4.6 4.6 0 0 1 9.2 0" />
    </Icon>
  ),
  output: (
    <Icon>
      <ellipse cx="8" cy="4" rx="4.6" ry="1.9" />
      <path d="M3.4 4v7.8c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9V4" />
      <path d="M3.4 7.9c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9" />
    </Icon>
  ),
};

export const PlusIcon = (
  <Icon>
    <path d="M8 3.2v9.6M3.2 8h9.6" />
  </Icon>
);
export const MinusIcon = (
  <Icon>
    <path d="M3.2 8h9.6" />
  </Icon>
);
export const FitIcon = (
  <Icon>
    <path d="M2.6 6V3.4a.8.8 0 0 1 .8-.8H6M10 2.6h2.6a.8.8 0 0 1 .8.8V6M13.4 10v2.6a.8.8 0 0 1-.8.8H10M6 13.4H3.4a.8.8 0 0 1-.8-.8V10" />
  </Icon>
);
export const TidyIcon = (
  <Icon>
    <path d="M2.6 4h3.2M6.4 8h3.2M9.4 12h4" />
    <circle cx="7.4" cy="4" r="1.1" />
    <circle cx="5.2" cy="8" r="1.1" />
    <circle cx="7.2" cy="12" r="1.1" />
  </Icon>
);
export const TrashIcon = (
  <Icon>
    <path d="M2.8 4.4h10.4M6 4.4V3.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7v1.2M4.2 4.4l.6 8.2c0 .5.4.9.9.9h4.6c.5 0 .9-.4.9-.9l.6-8.2" />
  </Icon>
);
const StraightIcon = (
  <Icon>
    <path d="M2.5 8h11" />
    <circle cx="2.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);
const CurveIcon = (
  <Icon>
    <path d="M2.5 11.5c4.5 0 4.5-7 11-7" />
    <circle cx="2.5" cy="11.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="4.5" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);
const ElbowIcon = (
  <Icon>
    <path d="M2.5 12.5h5.5V3.5h5.5" />
    <circle cx="2.5" cy="12.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="3.5" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);

export const CONNECTOR_STYLES: {
  value: EdgeStyle;
  label: string;
  icon: React.ReactNode;
}[] = [
  { value: "straight", label: "Straight connectors", icon: StraightIcon },
  { value: "curve", label: "Curved connectors", icon: CurveIcon },
  { value: "elbow", label: "Right-angle connectors", icon: ElbowIcon },
];
