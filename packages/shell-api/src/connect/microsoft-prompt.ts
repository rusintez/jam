import { microsoftConnectCapabilities } from "@uikit/connect";
import type { Env } from "../env";
import { microsoftConnectionSummary } from "./microsoft-store";

const renderConnected = (input: {
  microsoftEmail: string | null;
  capabilities: Record<string, boolean>;
}) => {
  const enabled = Object.entries(input.capabilities)
    .filter(([, available]) => available)
    .map(([name]) => name)
    .join(", ");
  return [
    "## Microsoft 365",
    `Connected Microsoft account: ${input.microsoftEmail ?? "unknown"}.`,
    `Enabled capabilities: ${enabled || "none"}.`,
    "Use microsoft_* tools for Outlook mail and drafts (microsoft_mail_*, microsoft_drafts_*), the user's calendars and events (microsoft_calendar_*), and OneDrive files and Word documents (microsoft_drive_*). Sends require approval.",
    "Limits: the signed-in user's mailbox, calendars, and OneDrive only; shared mailboxes/shared calendars may need broader scopes; SharePoint site-wide access, Contacts, Teams chat, and organization directory are unavailable.",
  ].join("\n");
};

export const renderMicrosoftConnectPrompt = async (
  env: Env,
  threadId: string,
) => {
  const thread = await env.DB.prepare(
    `SELECT w.account_id AS account_id
     FROM threads t JOIN workspaces w ON w.id = t.workspace_id
     WHERE t.id = ?`,
  )
    .bind(threadId)
    .first<{ account_id: string }>();
  if (!thread) return undefined;
  const summary = await microsoftConnectionSummary(env, thread.account_id);
  if (!summary.configured) return undefined;
  if (!summary.connected) {
    const reason = summary.needsReconnect
      ? "The Microsoft 365 connection needs to be reconnected"
      : "The Microsoft 365 connector is not connected";
    return `## Microsoft 365\n${reason}. The principal can reconnect it from Library → Connectors.`;
  }
  return renderConnected({
    microsoftEmail: summary.microsoftEmail,
    capabilities: microsoftConnectCapabilities(summary.scopes),
  });
};
