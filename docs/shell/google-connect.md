# Google Workspace connector (`@uikit/connect`)

The connector is a separate, non-restricted OAuth app for **Google Workspace data** on
top of the existing Shell Google sign-in client. It requests non-sensitive scopes
plus the sensitive `gmail.send` scope, and never requests restricted scopes. The
package `packages/connect` owns the scope catalog, OAuth helpers, token sealing,
Google API clients, and agent tools; `packages/shell-api` owns storage, routes,
principal authorization, and tool/resource wiring.

## Scope matrix (non-restricted: non-sensitive + sensitive `gmail.send`)

| Service                        | Requested scope(s)                                                                                                        | What works                                                                                                                                                                                            | What is intentionally unavailable                                                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                       | `openid`, `https://www.googleapis.com/auth/userinfo.email`, `https://www.googleapis.com/auth/userinfo.profile`            | Verify connected Google Account email/profile                                                                                                                                                         | —                                                                                                                                                                                                         |
| Gmail                          | `https://www.googleapis.com/auth/gmail.labels`, `https://www.googleapis.com/auth/gmail.send`                              | List/create/update/delete Gmail labels; send email (plain text or multipart HTML, cc/bcc, optional `threadId`) with approval                                                                          | Reading, searching, or browsing messages and managing drafts (`gmail.readonly`, `gmail.metadata`, `gmail.compose`, `gmail.modify` are restricted)                                                         |
| Calendar                       | `https://www.googleapis.com/auth/calendar.app.created`, `https://www.googleapis.com/auth/calendar.events.public.readonly` | Create/delete app-owned secondary calendars; list/get/create/update/delete events on those calendars; create Google Meet links on those events; read public calendar events by calendar id            | User primary/private/shared calendars, free/busy, changing existing calendars                                                                                                                             |
| Drive / Docs / Sheets / Slides | `https://www.googleapis.com/auth/drive.file`                                                                              | List/get/create/delete app-accessible files; upload text files/folders; export text; read/create/append/batchUpdate Docs; read/create/write/append/batchUpdate Sheets; read/create/batchUpdate Slides | Browsing the user's whole Drive, existing files the user did not pick for this app. `drive.file` supports the Google Picker later; there is no Picker UI yet, so current access is app-created files only |
| Contacts                       | none                                                                                                                      | —                                                                                                                                                                                                     | All People API contact scopes (`contacts`, `contacts.readonly`, `contacts.other.readonly`, `directory.readonly`) are sensitive and are not connected                                                      |
| Meet                           | `https://www.googleapis.com/auth/meetings.space.settings`                                                                 | Get a Meet space and update moderation/access/artifact settings using a meeting code, URL, or `spaces/{id}`                                                                                           | Space creation/metadata listings, conference records, participants, recordings/transcripts (sensitive/restricted). Meet links are created through app-created Calendar events                             |

Official references used for the tier check:

- [OAuth 2.0 Scopes for Google APIs](https://developers.google.com/identity/protocols/oauth2/scopes)
- [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Meet REST API authentication](https://developers.google.com/workspace/meet/api/guides/authenticate-authorize)
- [Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth)

The Cloud Console Data Access screen is the final source of truth for tier labels.
If any listed scope appears as Sensitive or Restricted there, stop and do not publish
the client until the mismatch is understood.

## New Google Cloud app setup

Use a **new** Google Cloud project/OAuth client rather than adding these scopes to
the sign-in client. The sign-in client stays limited to `openid` plus the userinfo
email/profile scopes only.

1. Create a Google Cloud project (e.g. `breezy-connect`) at
   <https://console.cloud.google.com/projectcreate>. Open **Google Auth Platform**.
2. Enable the APIs for the project, for example with `gcloud`:

   ```bash
   export PROJECT_ID=breezy-connect
   gcloud config set project "$PROJECT_ID"
   gcloud services enable \
     gmail.googleapis.com \
     calendar-json.googleapis.com \
     drive.googleapis.com \
     docs.googleapis.com \
     sheets.googleapis.com \
     slides.googleapis.com \
     meet.googleapis.com
   ```

3. **Branding / Audience**: set app name `Breezy Connect`, support email and
   developer contact `vlad@zsx.app`, application home page
   `https://breezy.zsx.app`, and authorized domain `zsx.app` (the registrable
   domain; Google auto-adds it from the callback subdomain — do not enter only
   `breezy.zsx.app`). Set the public privacy policy URL to
   `https://privacy.zsx.app/`. Use `External`, then publish to `In production`;
   `Publish app` stays disabled until a privacy policy URL on an authorized
   domain is saved. The app requests one sensitive scope (`gmail.send`), so an
   External production app shows the unverified-app warning and is capped at 100
   users until OAuth verification/branding is complete. Sensitive scopes do not
   require the annual restricted-scope security assessment (CASA).
4. **Data Access** → Add scopes exactly (and only) these:

   ```text
   openid
   https://www.googleapis.com/auth/userinfo.email
   https://www.googleapis.com/auth/userinfo.profile
   https://www.googleapis.com/auth/gmail.labels
   https://www.googleapis.com/auth/gmail.send
   https://www.googleapis.com/auth/calendar.app.created
   https://www.googleapis.com/auth/calendar.events.public.readonly
   https://www.googleapis.com/auth/drive.file
   https://www.googleapis.com/auth/meetings.space.settings
   ```

5. **Clients** → Create OAuth client ID → **Web application** (name
   `Breezy Connect Web`). Add authorized redirect URIs:

   ```text
   https://breezy.zsx.app/api/shell/connect/google/callback
   http://localhost:5175/api/shell/connect/google/callback
   ```

   Copy the client ID and client secret into the Worker secrets below.

6. Configure Worker secrets (production) and local `.dev.vars`:

   ```bash
   cd packages/shell-api
   pnpm exec wrangler secret put GOOGLE_CONNECT_CLIENT_ID
   pnpm exec wrangler secret put GOOGLE_CONNECT_CLIENT_SECRET
   ```

   For the `breezy-connect` project, `GOOGLE_CONNECT_CLIENT_ID` and
   `GOOGLE_CONNECT_CLIENT_SECRET` are already uploaded to `uikit-shell-api`.
   Local `packages/shell-api/.dev.vars`:

   ```dotenv
   GOOGLE_CONNECT_CLIENT_ID=...
   GOOGLE_CONNECT_CLIENT_SECRET=...
   ```

   `SESSION_SECRET` is also required; it signs the OAuth state cookie and derives
   the AES-GCM key that seals access/refresh tokens in D1.

7. Apply the D1 migration and deploy:

   ```bash
   pnpm exec wrangler d1 migrations apply uikit-shell --remote
   pnpm --filter @uikit/shell-ui build
   pnpm exec wrangler deploy
   ```

   Migration `0026_google_connect.sql` is already applied remotely. Deploy from
   `main` (which includes Durable Object migration `v2` for `BoardDO`). Local dev
   applies the migration through Wrangler's D1 migrations during
   `wrangler dev` / `pnpm dev:api` setup.

8. **Privacy policy:** Google requires a public privacy policy URL on an
   authorized domain before `Publish app` is enabled. This project hosts it at
   `https://privacy.zsx.app/` with the assets-only Worker `breezy-privacy`. The
   same HTML is checked into `packages/shell-ui/public/privacy.html`; keep both
   in sync when the policy changes.

## Runtime behavior

- **Connect:** `GET /api/shell/connect/google/start?workspaceId=...&next=...`
  (principal only) sets a signed, short-lived `shell_google_connect_state` cookie
  and redirects to Google with `access_type=offline&prompt=consent`.
- **Callback:** `GET /api/shell/connect/google/callback` verifies the signed state
  and session/principal, exchanges the code, verifies the Google profile email,
  seals tokens with AES-GCM (account-bound AAD), and stores the connection in
  `google_connections` keyed by account. Refresh tokens are refreshed
  automatically; invalid grants flip `needs_reconnect` and require reconnecting
  from Library → Connectors.
- **Disconnect:** `POST /api/shell/connect/google/disconnect` revokes the token
  best-effort, deletes the connection and tracked app calendars, and audits
  `google.disconnected`.
- **App calendars:** `google_app_calendars` tracks secondary calendars created by
  the app because non-sensitive Calendar access cannot list the user's calendar
  list.
- **Agent access:** tools are exposed to the external MCP server, CoS tools, and
  principal thread agents (through `ThreadAgent`); execution is blocked for
  members. MCP resources:
  `shell://workspace/{id}/google` (status/capabilities/calendars),
  `shell://workspace/{id}/google-drive` (app-accessible files), and
  `shell://workspace/{id}/google-gmail` (labels). Thread/CoS prompts include a
  dynamic Google Workspace section only for the principal.
- **Approvals:** read-only Google tools are in `READ_ONLY_TOOLS`; destructive
  deletes (`gmail_labels_delete`, `google_calendar_delete`,
  `google_calendar_event_delete`, `google_drive_delete_file`) and external
  sends (`gmail_send_email`) use the durable approval gate. All mutating Google
  tools remain subject to the workspace `all` approval policy and plan mode.
- **UI:** Library → Connectors shows connection state, granted capabilities, the
  limitations, a Connect/Reconnect link, and Disconnect.

## Validation checklist after setting up the app

1. Open Library → Connectors, click **Connect Google**, verify consent lists the
   non-sensitive scopes plus Gmail send (no restricted scopes), and confirm the
   card shows the connected email.
2. In CoS or an MCP client call `google_connection_status`; capabilities should be
   enabled and Contacts/message-read capabilities absent.
3. Create an app calendar and an event with `createMeetLink: true`; verify the
   returned Meet link works.
4. Create a Doc and Sheet, append/update values, and export by id.
5. List and create a Gmail label; send a message with `gmail_send_email` and
   confirm approval is requested; confirm message-read and draft tools are not
   exposed.
6. Read a Meet space by meeting code/URL and patch a setting.
7. Disconnect in Library → Connectors; verify status returns not connected and
   token refresh no longer works.

## Clearing restricted scopes (not currently requested)

Reading Gmail (`gmail.readonly`) and managing drafts (`gmail.compose`) are
Google **restricted** scopes. Clearing them is a separate Google review process:

1. Complete brand verification on the OAuth Branding page: verified domain
   (Search Console ownership by a project owner/editor), public homepage
   describing the app, privacy policy hosted on the same domain and linked from
   both homepage and OAuth consent screen, and accurate app contact info.
2. Submit the app in the OAuth **Verification Center** with the restricted
   scopes added on **Data Access**, a scope justification explaining why narrower
   scopes do not work, and an unlisted demo video showing the English OAuth
   consent flow and the feature using each requested scope.
3. Complete the annual **CASA security assessment** (App Defense Alliance, AL1
   or AL2) with a Google-empanelled assessor when Google Trust & Safety
   requests it. Restricted-scope apps that store or transmit data through a
   server require this and annual recertification (Letter of Validation).
4. Exceptions that skip OAuth verification: **Internal** user type limited to
   the owning Google Workspace/Cloud Identity organization, **Personal mode**
   limited to the creator's account, and limited-audience/testing apps (subject
   to unverified warnings and the 100-user cap). Internal apps avoid the
   unverified screen and user cap but only work for that organization.
