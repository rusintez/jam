import { googleConnectCapabilities } from "@uikit/connect";
import type { Env } from "../env";
import { googleConnectionSummary } from "./store";

const renderConnected = (input: {
  googleEmail: string | null;
  capabilities: Record<string, boolean>;
}) => {
  const enabled = Object.entries(input.capabilities)
    .filter(([, available]) => available)
    .map(([name]) => name)
    .join(", ");
  return [
    "## Google Workspace",
    `Connected Google account: ${input.googleEmail ?? "unknown"}.`,
    `Enabled capabilities: ${enabled || "none"}.`,
    "Use google_* and gmail_* tools for Gmail labels and sending email (gmail_send_email), app-created Google Calendars and public calendar events, app-accessible Drive/Docs/Sheets/Slides files (drive.file), and Google Meet space settings.",
    "Limits: Gmail labels and sending only (reading/searching mail and drafts require restricted scopes and are unavailable); Calendar app-created/public only; Drive/Docs/Sheets/Slides only files created or picked for this app; Meet settings only; Contacts unavailable.",
  ].join("\n");
};

export const renderGoogleConnectPrompt = async (env: Env, threadId: string) => {
  const thread = await env.DB.prepare(
    `SELECT w.account_id AS account_id
     FROM threads t JOIN workspaces w ON w.id = t.workspace_id
     WHERE t.id = ?`,
  )
    .bind(threadId)
    .first<{ account_id: string }>();
  if (!thread) return undefined;
  const summary = await googleConnectionSummary(env, thread.account_id);
  if (!summary.configured) return undefined;
  if (!summary.connected) {
    const reason = summary.needsReconnect
      ? "The Google Workspace connection needs to be reconnected"
      : "The Google Workspace connector is not connected";
    return `## Google Workspace\n${reason}. The principal can reconnect it from Library → Connectors.`;
  }
  return renderConnected({
    googleEmail: summary.googleEmail,
    capabilities: googleConnectCapabilities(summary.scopes),
  });
};
