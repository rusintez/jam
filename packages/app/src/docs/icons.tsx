import * as React from "react";

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 18 18",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.35,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const PlusIcon = (
  <svg {...iconProps}>
    <path d="M9 4v10M4 9h10" />
  </svg>
);
export const SunIcon = (
  <svg {...iconProps}>
    <circle cx="9" cy="9" r="3.2" />
    <path d="M9 1.8v1.7M9 14.5v1.7M1.8 9h1.7M14.5 9h1.7M3.9 3.9l1.2 1.2M12.9 12.9l1.2 1.2M14.1 3.9l-1.2 1.2M5.1 12.9l-1.2 1.2" />
  </svg>
);
export const MoonIcon = (
  <svg {...iconProps}>
    <path d="M14.6 11.7A6.4 6.4 0 0 1 6.3 3.4 6.5 6.5 0 1 0 14.6 11.7Z" />
  </svg>
);
export const MoreIcon = (
  <svg {...iconProps}>
    <path d="M9 4h.01M9 9h.01M9 14h.01" strokeWidth="2.4" />
  </svg>
);
