import * as React from "react";

export function IconBase({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="shell-icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const InboxIcon = (
  <IconBase>
    <path d="M4 5h16v14H4z" />
    <path d="M4 13h5l1.5 2h3L15 13h5" />
  </IconBase>
);

export const SparkIcon = (
  <IconBase>
    <path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z" />
    <path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16z" />
  </IconBase>
);

export const LibraryIcon = (
  <IconBase>
    <path d="M4 5h6v14H4zM14 5h6v14h-6zM10 9h4M10 14h4" />
  </IconBase>
);

export const ChevronIcon = (
  <IconBase>
    <path d="M7 10l5 5 5-5" />
  </IconBase>
);

export const MenuIcon = (
  <IconBase>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </IconBase>
);

export const PanelIcon = (
  <IconBase>
    <path d="M4 5h16v14H4zM15 5v14" />
  </IconBase>
);

export const LockIcon = (
  <IconBase>
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M8 10V7a4 4 0 018 0v3" />
  </IconBase>
);

export const SendIcon = (
  <IconBase>
    <path d="M4 5l16 7-16 7 3-7-3-7z" />
    <path d="M7 12h13" />
  </IconBase>
);

export const UsersIcon = (
  <IconBase>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20a6 6 0 0112 0M16 5.5a3 3 0 010 5.8M17 14a5 5 0 014 5" />
  </IconBase>
);

export const ThreadIcon = (
  <IconBase>
    <path d="M5 5h14v10H9l-4 4V5z" />
  </IconBase>
);

export const CloseIcon = (
  <IconBase>
    <path d="M6 6l12 12M18 6L6 18" />
  </IconBase>
);

export const PlusIcon = (
  <IconBase>
    <path d="M12 5v14M5 12h14" />
  </IconBase>
);

export const WorkspaceIcon = (
  <IconBase>
    <path d="M4 6h16v12H4zM4 10h16M9 10v8" />
  </IconBase>
);

export const BotIcon = (
  <IconBase>
    <rect x="5" y="8" width="14" height="11" rx="3" />
    <path d="M12 4v4M9 13h.01M15 13h.01M9 16h6" />
  </IconBase>
);
