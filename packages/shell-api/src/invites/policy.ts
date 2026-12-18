import type { IInviteKind, IInvitePreviewStatus } from "../contracts";

export type IInviteState = {
  kind: IInviteKind;
  email: string;
  acceptedAt: number | null;
  expiresAt: number;
};

export const inviteStatusOf = (
  invite: IInviteState,
  now: number,
): IInvitePreviewStatus => {
  if (invite.kind === "email" && invite.acceptedAt !== null) return "accepted";
  if (invite.expiresAt <= now) return "expired";
  return "pending";
};

export const inviteAllowsUser = (
  invite: Pick<IInviteState, "kind" | "email">,
  userEmail: string,
) =>
  invite.kind === "link" ||
  invite.email.toLowerCase() === userEmail.toLowerCase();
