export const GOOGLE_SCOPE = {
  openid: "openid",
  email: "email",
  profile: "profile",
  gmailLabels: "https://www.googleapis.com/auth/gmail.labels",
  gmailSend: "https://www.googleapis.com/auth/gmail.send",
  calendarAppCreated: "https://www.googleapis.com/auth/calendar.app.created",
  calendarPublicEvents:
    "https://www.googleapis.com/auth/calendar.events.public.readonly",
  driveFile: "https://www.googleapis.com/auth/drive.file",
  meetSpaceSettings: "https://www.googleapis.com/auth/meetings.space.settings",
} as const;

export const GOOGLE_REQUESTED_SCOPES = [
  GOOGLE_SCOPE.openid,
  GOOGLE_SCOPE.email,
  GOOGLE_SCOPE.profile,
  GOOGLE_SCOPE.gmailLabels,
  GOOGLE_SCOPE.gmailSend,
  GOOGLE_SCOPE.calendarAppCreated,
  GOOGLE_SCOPE.calendarPublicEvents,
  GOOGLE_SCOPE.driveFile,
  GOOGLE_SCOPE.meetSpaceSettings,
] as const;

export type IGoogleScopeTier = "non-sensitive" | "sensitive" | "restricted";

export type IGoogleScopeInfo = {
  scope: string;
  service: string;
  tier: IGoogleScopeTier;
  description: string;
};

export const GOOGLE_SCOPE_CATALOG: readonly IGoogleScopeInfo[] = [
  {
    scope: GOOGLE_SCOPE.openid,
    service: "identity",
    tier: "non-sensitive",
    description: "Associate the grant with a Google Account.",
  },
  {
    scope: GOOGLE_SCOPE.email,
    service: "identity",
    tier: "non-sensitive",
    description: "Read the connected Google Account email address.",
  },
  {
    scope: GOOGLE_SCOPE.profile,
    service: "identity",
    tier: "non-sensitive",
    description: "Read the connected Google Account basic profile.",
  },
  {
    scope: GOOGLE_SCOPE.gmailLabels,
    service: "gmail",
    tier: "non-sensitive",
    description: "See and edit Gmail labels (not messages).",
  },
  {
    scope: GOOGLE_SCOPE.gmailSend,
    service: "gmail",
    tier: "sensitive",
    description:
      "Send email on the connected user's behalf. Does not allow reading messages or drafts.",
  },
  {
    scope: GOOGLE_SCOPE.calendarAppCreated,
    service: "calendar",
    tier: "non-sensitive",
    description:
      "Create secondary calendars and manage events only on calendars created by this app.",
  },
  {
    scope: GOOGLE_SCOPE.calendarPublicEvents,
    service: "calendar",
    tier: "non-sensitive",
    description: "Read events on public Google Calendars.",
  },
  {
    scope: GOOGLE_SCOPE.driveFile,
    service: "drive",
    tier: "non-sensitive",
    description:
      "Access only Drive files created or explicitly picked for this app; also grants per-file Docs, Sheets, and Slides access.",
  },
  {
    scope: GOOGLE_SCOPE.meetSpaceSettings,
    service: "meet",
    tier: "non-sensitive",
    description: "Read and edit settings for Google Meet calls.",
  },
];

export const GOOGLE_CONNECT_LIMITATIONS = [
  "Gmail: labels use the non-sensitive gmail.labels scope, and sending email uses the sensitive gmail.send scope. Reading or searching mail and managing drafts require restricted Gmail scopes and are unavailable.",
  "Calendar: non-sensitive access only covers app-created calendars and public calendars. The user's primary and private calendars require sensitive Calendar scopes.",
  "Drive, Docs, Sheets, Slides: drive.file only exposes files this app created or the user explicitly picked. Listing or searching the user's whole Drive requires restricted Drive scopes.",
  "Contacts: no non-sensitive People API scope exposes contacts; contact sync/editing requires sensitive scopes and is not connected.",
  "Meet: non-sensitive access configures meeting-space settings. Conference records, participants, recordings, and transcripts require sensitive or restricted scopes. Meet links can still be created on app-created Calendar events.",
];

export type IGoogleConnectCapabilities = {
  gmailLabels: boolean;
  gmailSend: boolean;
  calendarAppCreated: boolean;
  calendarPublicEvents: boolean;
  driveFile: boolean;
  docs: boolean;
  sheets: boolean;
  slides: boolean;
  meetSpaceSettings: boolean;
};

const includesScope = (scopes: readonly string[], scope: string) =>
  scopes.includes(scope);

export const googleConnectCapabilities = (
  scopes: readonly string[],
): IGoogleConnectCapabilities => {
  const driveFile = includesScope(scopes, GOOGLE_SCOPE.driveFile);
  return {
    gmailLabels: includesScope(scopes, GOOGLE_SCOPE.gmailLabels),
    gmailSend: includesScope(scopes, GOOGLE_SCOPE.gmailSend),
    calendarAppCreated: includesScope(scopes, GOOGLE_SCOPE.calendarAppCreated),
    calendarPublicEvents: includesScope(
      scopes,
      GOOGLE_SCOPE.calendarPublicEvents,
    ),
    driveFile,
    docs: driveFile,
    sheets: driveFile,
    slides: driveFile,
    meetSpaceSettings: includesScope(scopes, GOOGLE_SCOPE.meetSpaceSettings),
  };
};

export const missingGoogleScopes = (scopes: readonly string[]) =>
  GOOGLE_REQUESTED_SCOPES.filter(scope => !scopes.includes(scope));
