export const MICROSOFT_SCOPE = {
  openid: "openid",
  profile: "profile",
  email: "email",
  offlineAccess: "offline_access",
  userRead: "User.Read",
  mailReadWrite: "Mail.ReadWrite",
  mailSend: "Mail.Send",
  calendarsReadWrite: "Calendars.ReadWrite",
  filesReadWrite: "Files.ReadWrite",
} as const;

export const MICROSOFT_REQUESTED_SCOPES = [
  MICROSOFT_SCOPE.openid,
  MICROSOFT_SCOPE.profile,
  MICROSOFT_SCOPE.email,
  MICROSOFT_SCOPE.offlineAccess,
  MICROSOFT_SCOPE.userRead,
  MICROSOFT_SCOPE.mailReadWrite,
  MICROSOFT_SCOPE.mailSend,
  MICROSOFT_SCOPE.calendarsReadWrite,
  MICROSOFT_SCOPE.filesReadWrite,
] as const;

export type IMicrosoftScopeInfo = {
  scope: string;
  service: string;
  description: string;
};

export const MICROSOFT_SCOPE_CATALOG: readonly IMicrosoftScopeInfo[] = [
  {
    scope: MICROSOFT_SCOPE.openid,
    service: "identity",
    description:
      "Sign in and issue an ID token for the connected Microsoft account.",
  },
  {
    scope: MICROSOFT_SCOPE.profile,
    service: "identity",
    description: "Read the connected account's basic profile.",
  },
  {
    scope: MICROSOFT_SCOPE.email,
    service: "identity",
    description: "Read the connected account's email claim.",
  },
  {
    scope: MICROSOFT_SCOPE.offlineAccess,
    service: "identity",
    description: "Receive a refresh token for long-lived connector access.",
  },
  {
    scope: MICROSOFT_SCOPE.userRead,
    service: "identity",
    description: "Verify the connected Microsoft account identity and email.",
  },
  {
    scope: MICROSOFT_SCOPE.mailReadWrite,
    service: "mail",
    description:
      "Read and search the signed-in user's mailbox, create and update drafts, and move or delete messages.",
  },
  {
    scope: MICROSOFT_SCOPE.mailSend,
    service: "mail",
    description: "Send email from the signed-in user's mailbox.",
  },
  {
    scope: MICROSOFT_SCOPE.calendarsReadWrite,
    service: "calendar",
    description:
      "List the signed-in user's calendars and read, create, update, and delete events.",
  },
  {
    scope: MICROSOFT_SCOPE.filesReadWrite,
    service: "drive",
    description:
      "Read and write the signed-in user's OneDrive files, including Word .docx documents.",
  },
];

export const MICROSOFT_CONNECT_LIMITATIONS = [
  "Microsoft Graph delegated permissions require the signed-in user's consent; tenant admins can require admin consent before users can connect.",
  "Mail: Mail.ReadWrite and Mail.Send cover the signed-in user's mailbox only. Shared mailboxes and other users require broader or application permissions.",
  "Calendar: Calendars.ReadWrite covers the signed-in user's calendars and events. Shared or delegated calendars may require Calendars.ReadWrite.Shared.",
  "Files and docs: Files.ReadWrite covers files in the signed-in user's OneDrive. Organization-wide SharePoint sites and other users' drives require Sites.ReadWrite.All or Files.ReadWrite.All and admin consent.",
  "Contacts, Teams chat, and organization directory data are not connected.",
];

export type IMicrosoftConnectCapabilities = {
  mailRead: boolean;
  mailSend: boolean;
  mailDrafts: boolean;
  calendar: boolean;
  drive: boolean;
  docs: boolean;
};

const includesScope = (scopes: readonly string[], scope: string) =>
  scopes.includes(scope);

export const microsoftConnectCapabilities = (
  scopes: readonly string[],
): IMicrosoftConnectCapabilities => {
  const mailReadWrite = includesScope(scopes, MICROSOFT_SCOPE.mailReadWrite);
  const files = includesScope(scopes, MICROSOFT_SCOPE.filesReadWrite);
  return {
    mailRead: mailReadWrite,
    mailSend: includesScope(scopes, MICROSOFT_SCOPE.mailSend),
    mailDrafts: mailReadWrite,
    calendar: includesScope(scopes, MICROSOFT_SCOPE.calendarsReadWrite),
    drive: files,
    docs: files,
  };
};

export const missingMicrosoftScopes = (scopes: readonly string[]) =>
  MICROSOFT_REQUESTED_SCOPES.filter(scope => !scopes.includes(scope));
