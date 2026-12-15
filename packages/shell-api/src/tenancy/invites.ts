import type { IAccountMemberRole, IThreadKind } from "../contracts";

export type IInvitePolicy = {
  threadKind: IThreadKind;
  readOnly: boolean;
  existingAccountRole: IAccountMemberRole | null;
  alreadyThreadMember: boolean;
};

export type IInviteAcceptPlan = {
  accountRole: IAccountMemberRole;
  addThreadMember: boolean;
};

export const planInviteAcceptance = (
  policy: IInvitePolicy,
): IInviteAcceptPlan | null => {
  if (policy.threadKind !== "thread" || policy.readOnly) return null;
  if (policy.existingAccountRole === "principal") {
    return { accountRole: "principal", addThreadMember: false };
  }
  return {
    accountRole: "member",
    addThreadMember: !policy.alreadyThreadMember,
  };
};
