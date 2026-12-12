import type * as React from "react";

export const LinkIcon = (
  <Icon>
    <path d="M7.2 10.8 10.8 7.2" />
    <path d="M6.3 12.2 4.8 13.7a2.5 2.5 0 0 1-3.5-3.5l2.2-2.2a2.5 2.5 0 0 1 3.5 0" />
    <path d="M11.7 5.8l1.5-1.5a2.5 2.5 0 0 1 3.5 3.5l-2.2 2.2a2.5 2.5 0 0 1-3.5 0" />
  </Icon>
);

export const CodeIcon = (
  <Icon>
    <path d="m6.5 5-4 4 4 4M11.5 5l4 4-4 4" />
  </Icon>
);

export function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const TOOL_ICON: Record<string, React.ReactNode> = {
  select: (
    <Icon>
      <path d="M4 3.5 14 10l-4.6.9-2.2 4.6z" />
    </Icon>
  ),
  hand: (
    <Icon>
      <path d="M6.2 9.5V5.8a1.1 1.1 0 0 1 2.2 0v3.1-4a1.1 1.1 0 0 1 2.2 0v4-2.8a1.1 1.1 0 0 1 2.2 0v4.1c0 2.7-1.6 4.3-4.2 4.3-2 0-3.2-.9-4.2-2.6l-1.1-2a1.1 1.1 0 0 1 1.9-1.1l1 1.7" />
    </Icon>
  ),
  sticky: (
    <Icon>
      <path d="M3.2 3.2h8.4l3.2 3.2v8.4H3.2z" />
      <path d="M11.6 3.2v3.2h3.2" />
    </Icon>
  ),
  rect: (
    <Icon>
      <rect x="3.2" y="4.2" width="11.6" height="9.6" rx="1.4" />
    </Icon>
  ),
  ellipse: (
    <Icon>
      <ellipse cx="9" cy="9" rx="5.9" ry="4.9" />
    </Icon>
  ),
  diamond: (
    <Icon>
      <path d="M9 2.6 15.4 9 9 15.4 2.6 9z" />
    </Icon>
  ),
  text: (
    <Icon>
      <path d="M4 4.5h10M9 4.5v9M6.6 13.5h4.8" />
    </Icon>
  ),
  section: (
    <Icon>
      <path d="M2.8 4.2h12.4v9.6H2.8z" />
      <path d="M2.8 7.2h12.4" />
    </Icon>
  ),
};

export const UndoIcon = (
  <Icon>
    <path d="M6.5 5.2H3.2V2" />
    <path d="M3.5 5A6.2 6.2 0 1 1 3.2 12" />
  </Icon>
);
export const RedoIcon = (
  <Icon>
    <path d="M11.5 5.2h3.3V2" />
    <path d="M14.5 5A6.2 6.2 0 1 0 14.8 12" />
  </Icon>
);
export const DownloadIcon = (
  <Icon>
    <path d="M9 2.5v8.2M5.8 7.8 9 11l3.2-3.2M3.2 13.8v1.4h11.6v-1.4" />
  </Icon>
);
export const ImageIcon = (
  <Icon>
    <rect x="3" y="3.5" width="12" height="11" rx="1.4" />
    <circle cx="6.8" cy="7.2" r="1.3" />
    <path d="m4 12.8 3.2-3 2.3 2 2-1.8 2.5 2.8" />
  </Icon>
);
export const IconGlyph = (
  <Icon>
    <path d="M9 2.8 10.4 6.6 14.2 8 10.4 9.4 9 13.2 7.6 9.4 3.8 8 7.6 6.6Z" />
    <path d="M13.5 11.5 14.2 13.3 16 14 14.2 14.7 13.5 16.5 12.8 14.7 11 14 12.8 13.3Z" />
  </Icon>
);
export const PdfIcon = (
  <Icon>
    <path d="M4.5 2.5h6l3 3v10h-9z" />
    <path d="M10.5 2.5v3h3M6.5 9h5M6.5 11.5h5M6.5 14h3" />
  </Icon>
);
export const SunIcon = (
  <Icon>
    <circle cx="9" cy="9" r="3.2" />
    <path d="M9 1.8v1.7M9 14.5v1.7M1.8 9h1.7M14.5 9h1.7M3.9 3.9l1.2 1.2M12.9 12.9l1.2 1.2M14.1 3.9l-1.2 1.2M5.1 12.9l-1.2 1.2" />
  </Icon>
);
export const MoonIcon = (
  <Icon>
    <path d="M14.6 11.7A6.4 6.4 0 0 1 6.3 3.4 6.5 6.5 0 1 0 14.6 11.7Z" />
  </Icon>
);
export const MoreIcon = (
  <Icon>
    <path d="M9 4h.01M9 9h.01M9 14h.01" strokeWidth="2.4" />
  </Icon>
);
export const FullscreenIcon = (
  <Icon>
    <path d="M7 3H3v4M11 3h4v4M15 11v4h-4M7 15H3v-4" />
  </Icon>
);
export const ExitFullscreenIcon = (
  <Icon>
    <path d="M3 7h4V3M15 7h-4V3M11 15v-4h4M3 11h4v4" />
  </Icon>
);
export const SearchIcon = (
  <Icon>
    <circle cx="7.8" cy="7.8" r="4.7" />
    <path d="m11.3 11.3 4 4" />
  </Icon>
);
export const UserIcon = (
  <Icon>
    <circle cx="9" cy="6.2" r="2.7" />
    <path d="M3.8 15.2c.6-2.7 2.4-4.1 5.2-4.1s4.6 1.4 5.2 4.1" />
  </Icon>
);
export const BoardsIcon = (
  <Icon>
    <rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1.2" />
    <rect x="10" y="2.5" width="5.5" height="5.5" rx="1.2" />
    <rect x="2.5" y="10" width="5.5" height="5.5" rx="1.2" />
    <rect x="10" y="10" width="5.5" height="5.5" rx="1.2" />
  </Icon>
);
export const DuplicateIcon = (
  <Icon>
    <rect x="3" y="3" width="12" height="12" rx="1.5" />
    <path d="M9 6v6M6 9h6" />
  </Icon>
);
export const CopyIcon = (
  <Icon>
    <rect x="6.2" y="6.2" width="8.6" height="8.6" rx="1.2" />
    <path d="M3.2 11.2V4.4c0-.7.5-1.2 1.2-1.2h6.8" />
  </Icon>
);
export const CutIcon = (
  <Icon>
    <circle cx="5" cy="13" r="2" />
    <circle cx="13" cy="13" r="2" />
    <path d="m6.5 11.5 7-9M11.5 11.5l-7-9" />
  </Icon>
);
export const PasteIcon = (
  <Icon>
    <rect x="4" y="3.5" width="10" height="12" rx="1.4" />
    <path d="M7 3.5V2.2h4v1.3M6.5 7h5M6.5 10h5M6.5 13h3" />
  </Icon>
);
export const SelectAllIcon = (
  <Icon>
    <rect
      x="3"
      y="3"
      width="12"
      height="12"
      rx="1.4"
      strokeDasharray="2.2 2.2"
    />
    <path d="m6 9 2 2 4-4" />
  </Icon>
);
export const ClearIcon = (
  <Icon>
    <path d="m5 5 8 8M13 5l-8 8" />
  </Icon>
);
export const EditIcon = (
  <Icon>
    <path d="M4 14h3l7.2-7.2a1.6 1.6 0 0 0-2.3-2.3L4.7 11.7 4 14Z" />
    <path d="m10.8 5.2 2 2" />
  </Icon>
);

export const TrashIcon = (
  <Icon>
    <path d="M3 5h12M7 5V3.5c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7V5M4.6 5l.6 9c0 .6.5 1 1 1h5.6c.5 0 1-.4 1-1l.6-9" />
  </Icon>
);
export const MinusIcon = (
  <Icon>
    <path d="M4 9h10" />
  </Icon>
);
export const PlusIcon = (
  <Icon>
    <path d="M9 4v10M4 9h10" />
  </Icon>
);
export const FitIcon = (
  <Icon>
    <path d="M3 7V4a1 1 0 0 1 1-1h3M11 3h3a1 1 0 0 1 1 1v3M15 11v3a1 1 0 0 1-1 1h-3M7 15H4a1 1 0 0 1-1-1v-3" />
    <rect x="6.5" y="6.5" width="5" height="5" rx="1" />
  </Icon>
);

export const LayerUpIcon = (
  <Icon>
    <path d="M3 10.5 9 6l6 4.5M3 14 9 9.5l6 4.5" />
  </Icon>
);
export const LayerFrontIcon = (
  <Icon>
    <path d="M3 9.5 9 5l6 4.5M3 13 9 8.5l6 4.5M3 16h12" />
  </Icon>
);
export const LayerDownIcon = (
  <Icon>
    <path d="M3 4 9 8.5l6-4.5M3 7.5 9 12l6-4.5" />
  </Icon>
);
export const LayerBackIcon = (
  <Icon>
    <path d="M3 5 9 9.5l6-4.5M3 8.5 9 13l6-4.5M3 2h12" />
  </Icon>
);
export const GroupIcon = (
  <Icon>
    <rect x="2.5" y="2.5" width="6" height="6" rx="1" />
    <rect x="9.5" y="9.5" width="6" height="6" rx="1" />
    <path d="M9 2.5h1.5V5M9 15.5H6.5V13" />
  </Icon>
);
export const UngroupIcon = (
  <Icon>
    <rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1" />
    <rect x="10" y="10" width="5.5" height="5.5" rx="1" />
    <path d="m9 9 2-2M7 11l-2 2" />
  </Icon>
);
