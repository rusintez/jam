export const timeLabel = (timestamp: number) => {
  const minutes = Math.floor(Math.max(0, Date.now() - timestamp) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(timestamp).toLocaleDateString();
};

export const displayName = (author: CommentAuthor) =>
  author.name?.trim() || author.email.split("@")[0] || "Someone";

export const initials = (author: CommentAuthor) =>
  displayName(author)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2) || "?";

export const errorText = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback;

import type { CommentAuthor } from "./types";
