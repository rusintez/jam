import * as React from "react";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

export function Avatar({
  name,
  picture,
  small = false,
}: {
  name: string;
  picture?: string | null;
  small?: boolean;
}) {
  return (
    <span
      className={small ? "shell-avatar shell-avatar--small" : "shell-avatar"}
      aria-hidden="true"
      title={name}
    >
      {picture ? (
        <img src={picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
