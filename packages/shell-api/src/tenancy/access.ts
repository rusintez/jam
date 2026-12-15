import type {
  IAccountMemberRole,
  ICapabilities,
  IThreadKind,
} from "../contracts";

export type IAccessSubject = {
  userId: string;
  principalUserId: string;
};

export type IThreadPolicy = {
  kind: IThreadKind;
  readOnly: boolean;
  memberIds: readonly string[];
};

export const isPrincipal = (subject: IAccessSubject) =>
  subject.userId === subject.principalUserId;

export const capabilitiesFor = (subject: IAccessSubject): ICapabilities => {
  const principal = isPrincipal(subject);
  return {
    principal,
    cos: principal,
    library: principal,
    manageWorkspace: principal,
    createThread: principal,
    inviteToThread: principal,
    linkResources: principal,
  };
};

export const canManageWorkspace = (subject: IAccessSubject) =>
  isPrincipal(subject);

export const canAccessCos = (subject: IAccessSubject) => isPrincipal(subject);

export const canAccessLibrary = (subject: IAccessSubject) =>
  isPrincipal(subject);

export const canAccessWorkspace = (
  subject: IAccessSubject,
  workspace: { hasSharedThread: boolean },
) => isPrincipal(subject) || workspace.hasSharedThread;

export const canAccessThread = (
  subject: IAccessSubject,
  thread: IThreadPolicy,
) => {
  if (isPrincipal(subject)) return true;
  if (thread.kind === "cos") return false;
  return thread.memberIds.includes(subject.userId);
};

export const canWriteThread = (
  subject: IAccessSubject,
  thread: IThreadPolicy,
) => {
  if (thread.readOnly) return false;
  if (isPrincipal(subject)) return true;
  return thread.kind === "thread" && thread.memberIds.includes(subject.userId);
};

export const canInviteToThread = (
  subject: IAccessSubject,
  thread: IThreadPolicy,
) => isPrincipal(subject) && thread.kind === "thread" && !thread.readOnly;

export const canLinkResource = (
  subject: IAccessSubject,
  thread: IThreadPolicy,
) => canInviteToThread(subject, thread);

export const roleForMember = (subject: IAccessSubject): IAccountMemberRole =>
  isPrincipal(subject) ? "principal" : "member";
