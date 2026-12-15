import * as React from "react";
import {
  Avatar as UIAvatar,
  AvatarFallback,
  AvatarImage,
} from "@ui-sdk/react/avatar";
import { BotIcon } from "lucide-react";

export const initials = (name: string) => {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(part => /[a-z0-9]/i.test(part));
  if (!parts.length) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 1).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
};

export function Avatar({
  name,
  picture,
  small = false,
  agent = false,
}: {
  name: string;
  picture?: string | null;
  small?: boolean;
  agent?: boolean;
}) {
  const className = [
    "shell-avatar",
    small ? "shell-avatar--small" : "",
    agent ? "shell-avatar--agent" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <UIAvatar className={className} title={name}>
      {picture ? (
        <AvatarImage
          src={picture}
          alt={name}
          referrerPolicy="no-referrer"
          className="shell-avatar-image"
        />
      ) : null}
      <AvatarFallback className="shell-avatar-fallback">
        {agent ? (
          <BotIcon size={small ? 12 : 15} aria-hidden="true" />
        ) : (
          initials(name)
        )}
      </AvatarFallback>
    </UIAvatar>
  );
}
