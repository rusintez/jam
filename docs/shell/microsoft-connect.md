# Microsoft 365 connector (`@uikit/connect`)

The Microsoft connector is a separate Microsoft Entra ID / Microsoft identity
platform OAuth app for **Microsoft Graph** data: Outlook mail and drafts, Outlook
calendars and events, and OneDrive files including Word `.docx` documents. It is
independent from the Shell Google sign-in client and the Google Workspace
connector. `packages/connect` owns the Microsoft scope catalog, OAuth helpers,
Graph HTTP client, document helpers, and agent tools; `packages/shell-api` owns
D1 storage, routes, principal authorization, and MCP/CoS/thread wiring.

## Scope matrix

| Service          | Delegated Microsoft Graph permissions                       | What works                                                                                                                                  | What is intentionally unavailable                                                                                                                            |
| ---------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity         | `openid`, `profile`, `email`, `offline_access`, `User.Read` | Verify connected Microsoft account; refresh token                                                                                           | —                                                                                                                                                            |
| Outlook mail     | `Mail.ReadWrite`, `Mail.Send`                               | List/search inbox/folders, read messages, create/update/delete/send drafts, send email with approval                                        | Shared mailboxes and other users' mailboxes (require broader/application permissions); mailbox settings                                                      |
| Outlook calendar | `Calendars.ReadWrite`                                       | List all calendars of the signed-in user; list/get/create/update/delete events; optional Microsoft Teams online meeting link on events      | Shared/delegated calendars may require `Calendars.ReadWrite.Shared`; no room/resource mailbox administration                                                 |
| OneDrive / docs  | `Files.ReadWrite`                                           | List/search files and folders, read text files and Word `.docx` as text, create/update text and `.docx` files, create folders, delete items | Organization-wide SharePoint sites and other users' drives (`Sites.ReadWrite.All` / `Files.ReadWrite.All`, admin consent); Excel workbook structured editing |
| Contacts / Teams | none                                                        | —                                                                                                                                           | Contacts, Teams chat/channels, directory data are not connected                                                                                              |

Delegated Graph permissions require the signed-in user's consent. Tenant
administrators can require admin consent before users can connect; the app's
API permissions blade can grant admin consent for the tenant if allowed. There
is no Google-style "publish app" or CASA review for these delegated scopes.

## New Microsoft Entra app registration

Use a **new** app registration rather than modifying any other Microsoft app.

1. Sign in to the Microsoft Entra admin center / Azure portal with a work or
   school Microsoft account. If prompted, create a free Azure account/default
   directory. Personal Microsoft accounts can be supported by the app, but
   creating the Entra app registration requires a directory/tenant.
2. Create **App registration**:
   - Name: `Breezy Connect`
   - Supported account types: **Accounts in any organizational directory (Any
     Microsoft Entra ID tenant - Multitenant) and personal Microsoft accounts**
     (use `MICROSOFT_CONNECT_TENANT_ID=common`; choose `organizations` or
     `consumers` only if narrowing intentionally).
   - Redirect URI: platform **Web**:
     ```text
     https://breezy.zsx.app/api/shell/connect/microsoft/callback
     http://localhost:5175/api/shell/connect/microsoft/callback
     ```
3. Copy the **Application (client) ID**.
4. **Certificates & secrets** → new client secret; copy the secret **Value**
   immediately.
5. **API permissions** → add Microsoft Graph **delegated** permissions:
   ```text
   openid
   profile
   email
   offline_access
   User.Read
   Mail.ReadWrite
   Mail.Send
   Calendars.ReadWrite
   Files.ReadWrite
   ```
   Grant admin consent if the tenant requires it. The connector requests these
   same scopes on the authorization redirect.
6. **Branding & properties / Branding** (optional but recommended): set
   publisher/verified domain `zsx.app`, privacy policy
   `https://privacy.zsx.app/`, and support contact `vlad@zsx.app`. There is no
   separate publish step for a multitenant app; users/admin consent at first
   sign-in.
7. Configure Worker secrets:
   ```bash
   cd packages/shell-api
   pnpm exec wrangler secret put MICROSOFT_CONNECT_CLIENT_ID
   pnpm exec wrangler secret put MICROSOFT_CONNECT_CLIENT_SECRET
   # optional, defaults to "common"
   pnpm exec wrangler secret put MICROSOFT_CONNECT_TENANT_ID
   ```
   Local `packages/shell-api/.dev.vars`:
   ```dotenv
   MICROSOFT_CONNECT_CLIENT_ID=...
   MICROSOFT_CONNECT_CLIENT_SECRET=...
   MICROSOFT_CONNECT_TENANT_ID=common
   ```
   `SESSION_SECRET` is required to sign the OAuth state cookie and derive the
   AES-GCM key that seals access/refresh tokens in D1.
8. Apply migration `0028_microsoft_connect.sql` and deploy from `main`:
   ```bash
   pnpm exec wrangler d1 migrations apply uikit-shell --remote
   pnpm --filter @uikit/shell-ui build
   pnpm exec wrangler deploy
   ```
   Keep the public privacy policy at `https://privacy.zsx.app/` in sync with
   `packages/shell-ui/public/privacy.html` (assets-only `breezy-privacy` Worker).

## Runtime behavior

- **Connect:** `GET /api/shell/connect/microsoft/start?workspaceId=...&next=...`
  (principal only) sets the signed short-lived `shell_microsoft_connect_state`
  cookie and redirects to
  `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize` with
  `prompt=consent` and `offline_access`.
- **Callback:** `GET /api/shell/connect/microsoft/callback` verifies signed state
  and principal access, exchanges the code at
  `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token`, verifies the
  account through `GET https://graph.microsoft.com/v1.0/me`, seals tokens with
  AES-GCM (account-bound AAD), and stores the connection in
  `microsoft_connections` keyed by account. Refresh is automatic; invalid grants
  flip `needs_reconnect` and require reconnecting in Library → Connectors.
- **Disconnect:** `POST /api/shell/connect/microsoft/disconnect` deletes stored
  tokens and audits `microsoft.disconnected`. Microsoft has no standard OAuth
  token revocation endpoint, so users should also revoke the app from their
  Microsoft account permissions page when desired.
- **Agent access:** Microsoft tools are exposed to the external MCP server, CoS
  tools, and principal thread agents; execution is blocked for members. MCP
  resources: `shell://workspace/{id}/microsoft` (status/capabilities),
  `/microsoft-calendars`, `/microsoft-drive`, and `/microsoft-mail`.
- **Approvals:** read-only listing/get/read tools are in `READ_ONLY_TOOLS`.
  `microsoft_mail_send` and `microsoft_drafts_send` are external actions;
  `microsoft_drafts_delete`, `microsoft_calendar_event_delete`, and
  `microsoft_drive_delete` are destructive. All mutating Microsoft tools remain
  subject to workspace approval policy and plan mode.
- **Tools:** `microsoft_connection_status`, `microsoft_mail_list`,
  `microsoft_mail_get`, `microsoft_mail_send`, `microsoft_drafts_list`,
  `microsoft_drafts_get`, `microsoft_drafts_create`,
  `microsoft_drafts_update`, `microsoft_drafts_delete`, `microsoft_drafts_send`,
  `microsoft_calendar_list`, `microsoft_calendar_events_list`,
  `microsoft_calendar_event_get`, `microsoft_calendar_event_create`,
  `microsoft_calendar_event_update`, `microsoft_calendar_event_delete`,
  `microsoft_drive_list`, `microsoft_drive_get`, `microsoft_drive_read_file`,
  `microsoft_drive_create_file`, `microsoft_drive_update_file`,
  `microsoft_drive_create_folder`, `microsoft_drive_delete`.
- **UI:** Library → Connectors shows Google Workspace and Microsoft 365 cards
  with connection state, granted capabilities, limitations, Connect/Reconnect,
  and Disconnect.

## Validation checklist

1. Library → Connectors → **Connect Microsoft 365**; consent should list Mail,
   Calendars, OneDrive, User.Read and offline access. Confirm the card shows the
   connected Microsoft email.
2. Call `microsoft_connection_status`; capabilities should match granted scopes.
3. List/search mail, read a message, create/update/delete a draft, and send an
   email (approval requested).
4. List calendars, create an event with `createTeamsLink: true`, update/delete it.
5. List OneDrive files, create a `.docx` file from text, read it back as text,
   update it, create a folder, and delete it (approval for destructive delete).
6. Disconnect in Library → Connectors; status should return not connected and
   token refresh should stop working.
