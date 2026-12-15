import * as React from "react";
import type { BoardUser, IBoardPresenceUser } from "../../app-types";

export function BoardPresence({
  users,
  user,
}: {
  users: IBoardPresenceUser[];
  user?: BoardUser | null;
}) {
  const collaborators = user
    ? users.filter(person => person.userId !== user.id)
    : users;
  if (!collaborators.length) return null;
  return (
    <>
      <span className="board-status-divider" aria-hidden="true" />
      <span
        className="board-presence-avatars"
        aria-label={`${collaborators.length} collaborators online`}
      >
        {collaborators.slice(0, 4).map(person => (
          <span
            className="board-presence-avatar"
            key={person.clientId}
            style={{ background: person.color ?? "var(--b-accent)" }}
            title={person.name}
          >
            {person.picture ? (
              <img src={person.picture} alt="" referrerPolicy="no-referrer" />
            ) : (
              person.name
                .replace(/^Guest /, "")
                .slice(0, 2)
                .toUpperCase()
            )}
          </span>
        ))}
      </span>
    </>
  );
}
