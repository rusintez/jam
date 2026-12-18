import * as React from "react";
import type {
  ITeamInvite,
  ITeamMember,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import { Avatar } from "./avatar";

const expiryText = (timestamp: number) => {
  try {
    return `expires ${new Date(timestamp).toLocaleDateString()}`;
  } catch {
    return "pending";
  }
};

function TeammateRow({ member }: { member: ITeamMember }) {
  return (
    <article className="shell-teammate-row">
      <Avatar name={member.name} small />
      <div className="shell-teammate-copy">
        <strong>{member.name || member.email}</strong>
        <span>{member.email}</span>
      </div>
      <span className="shell-pill">
        {member.role === "principal" ? "Principal" : "Member"}
      </span>
    </article>
  );
}

function InviteRow({ invite }: { invite: ITeamInvite }) {
  return (
    <article className="shell-teammate-row">
      <div className="shell-teammate-copy">
        <strong>{invite.email ?? "Anyone with link"}</strong>
        <span>
          {invite.threadTitle} · {expiryText(invite.expiresAt)}
        </span>
      </div>
      <span className="shell-pill">
        {invite.kind === "link" ? "Share link" : "Pending"}
      </span>
    </article>
  );
}

export function TeammatesCategoryView({
  team,
  loading,
}: {
  team: IWorkspaceTeam | null;
  loading: boolean;
}) {
  if (loading && !team) {
    return (
      <div className="shell-workspace-loading">
        <span className="shell-spinner" aria-hidden="true" />
        Loading teammates…
      </div>
    );
  }
  if (!team) return null;
  return (
    <div className="shell-teammates-view">
      <section className="shell-library-section">
        <div className="shell-library-section-head">
          <h2>Members</h2>
          <span>{team.members.length}</span>
        </div>
        <div className="shell-teammates-list">
          {team.members.map(member => (
            <TeammateRow key={member.userId} member={member} />
          ))}
        </div>
      </section>
      {team.invites.length > 0 ? (
        <section className="shell-library-section">
          <div className="shell-library-section-head">
            <h2>Pending invites</h2>
            <span>{team.invites.length}</span>
          </div>
          <div className="shell-teammates-list">
            {team.invites.map(invite => (
              <InviteRow key={invite.id} invite={invite} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
