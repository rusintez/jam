import * as React from "react";

export function CommentsPaneError({ message }: { message: string }) {
  return (
    <p className="board-comment-error" role="alert">
      {message}
    </p>
  );
}

// Lucide message-square (ISC): https://lucide.dev/icons/message-square
export function CommentIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

type ICommentPositionStyle = React.CSSProperties & {
  "--board-comment-left": string;
  "--board-comment-top": string;
};

export function commentPosition({
  screen,
  width = 360,
}: {
  screen: { x: number; y: number };
  width?: number;
}): ICommentPositionStyle {
  const left = Math.min(
    window.innerWidth - width - 16,
    Math.max(16, screen.x - width / 2),
  );
  const height = window.visualViewport?.height ?? window.innerHeight;
  const top = Math.max(72, Math.min(screen.y + 18, height - 420));
  return {
    "--board-comment-left": `${Math.max(12, left)}px`,
    "--board-comment-top": `${top}px`,
  };
}
