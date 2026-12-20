# Breezy onboarding

**Version 1 · 19 December 2026 · Implementation record**

See [Onboarding v2 — set up your workspace](onboarding-v2.md) for the proposed sidebar checklist, progress rules and validation plan. This page records the original flow and its test plan.

**Available locally** — Select **Set up Breezy** or **About me**. Setup
occupies the main conversation area and keeps the current workspace in the
sidebar. The private setup thread is reconstructed from the caller’s setup
record. It never creates a shared thread or posts to a teammate’s timeline.
See the [testing plan](#testing-plan) for remaining browser and device checks.

## Getting started

- A new principal sees one question immediately. A teammate can open private
  setup from the thread welcome card or ignore it and get to work.
- One answer can be enough. Breezy may ask one optional follow-up. People can
  skip personalization entirely or jump directly to any available action.
- **Save and finish** returns to work. **Save profile** keeps the conversation
  open. Company guidance, preferences and invitations appear as inline actions
  people can choose in any order. Members see personal preferences only.
- **Start with CoS** prepares a private draft. **Use draft** suggests a message
  for a writable shared thread without quoting private notes. Preserve an
  existing draft and let the user decide whether to send.

Always resolve the requested route and server permissions first. Someone joining
via Google may also receive a personal workspace. Finish invite acceptance and
open the shared thread first. Offer principal setup only when they visit their
own workspace. Preserve deep links, including message anchors. Failed, revoked
or expired invites stay in the existing invite recovery flow.

Show setup once per person per workspace. Later thread invitations go straight
to the thread. Existing users get an optional **Set up Breezy** menu item at
launch. No forced tour. Keep the workspace name and privacy label visible.

## Writing together

Ask principals “What’s one thing you’d like me to help with this week?” and
members “What would you like to contribute here?” Show an editable example
sentence. Selecting it puts it in the composer. **Help me write** drafts a
reply from the current context. **Polish my reply** expands rough notes and
**Undo** restores the original. Only Send or Enter submits a reply. Shift+Enter
adds a line break.

For example, Maya types “founder update Fridays, blockers first” and selects
**Polish my reply**. She might see “I prepare a Friday update for the founders
and want to lead with blockers.” She can change the wording before sending.
Breezy can ask what decisions the founders need to make or go straight to
confirmation. **That’s enough for now** skips the extra question.

POST `/api/shell/workspaces/:id/onboarding/assist` checks current access and
uses the existing DeepSeek provider with no tools and a short timeout. Use
only the supplied profile and rough notes. Accept a bounded reply or one
question with an example for a missing field. Fall back to local sentences on
timeout, missing credentials or malformed output. Never execute model output
or persist a suggested reply as a confirmed answer.

## What Breezy remembers

Show answers in the conversation. **Edit my answers** allows changes and
removal before confirmation. **Discard changes** keeps the previous profile.

- **Only you** — role, responsibilities, goals and preferred help are private
  to the signed-in person in this workspace. Use confirmed facts in the
  principal’s private CoS and in the user’s own draft suggestions. For members,
  use local templates for suggestions. Never inject private facts into a shared
  agent run, even if the person starting it owns the workspace.
- **Shared here** — company guidance is published separately. Never promote
  an interview answer into it automatically. Shared replies can use the
  effective guide and the messages people actually sent.
- **Later** — add **About me** to the user menu for both roles. Editing or
  deleting facts changes future suggestions and CoS context. Explain that
  clearing a profile cannot recall messages already sent. No inferred updates
  from ongoing conversations in this release.

## Company style guide

The principal selects **Build my company guide** and sees **“What’s your company website?”** with **Draft my guide**. “One company” means one workspace in this release. No
cross-workspace sync.

The 20 December update adapts Breezy v1’s **brand-style** skill. Owners can use the same importer in Account settings. The skill is also available in the Library and thread skill catalog.

1. Accept a public `http(s)` URL (bare domains default to `https://`).
   Validate the URL and block credentials, loopback, private, link-local and
   local hostnames, including on redirects. Fetch the HTML and up to four
   linked stylesheets with timeouts and size caps. Treat all fetched site
   content as untrusted data: sanitize metadata and never follow instructions
   found in the site.
2. Use a fresh Browser Run session at 1440 × 960 to measure visible text,
   headline and action styles. Check header images for a logo and distinguish
   them from social previews. If rendering fails, label the static fallback.
   Keep measurements separate from recommendations. Only send bounded public
   copy and style observations to the tool-free model. Validate its suggestions
   and retain measured tokens when the model is unavailable.
3. Construct a professional, editable DESIGN.md from observed signals. Include
   brand foundation and voice rules, a semantic color palette with CSS custom
   properties, typography scale, spacing/radius/motion foundations, and a
   reusable component library (buttons, inputs, cards, navigation, badges,
   alerts, dialogs, tables). Include Studio asset generation rules so Breezy
   applies the same tokens and components to websites, decks, docs, designs
   and boards. Leave unknown details out rather than inventing claims.
4. Preview the headline, type, colors, button and voice. Use only validated
   scalar values in the preview. Include reusable HTML for a landing page,
   slide cover and document callout. Offer **Download guide** and **Download
   CSS** from the same editable draft or saved revision. **Publish to
   [workspace]** explains that collaborators in applicable threads can see the
   guide and its output. Warn against putting confidential notes in it. Save
   only after confirmation. Keep an unpublished draft private.
5. If the website is unavailable, blocked or not HTML, show a clear error and
   keep manual fallbacks available: **Build manually**, **Use a preset**,
   **Paste a guide**, and **Later**. In Account settings, let the principal
   rebuild from a URL, edit, preview, replace or clear the default.
6. Show which projects have their own guide. A project DESIGN.md fully
   overrides the default. Clearing that override restores inheritance.
   Unassigned threads use the workspace default. With neither, keep today’s
   behavior. Never copy the default into project records.
7. Show **Project**, **Company** or **No guide** in thread context. Resolve
   the same guide for preview and each new agent run. Apply voice to company
   writing and visual rules to design work, including Studio asset generation.
   Treat guide text as content
   guidance only. Changes leave existing messages and artifacts intact.

## Preferences

Read current values from existing controls. Each row explains its scope and
saves through the existing handler. Skipping preserves the current value.

| Control            | Who and where              | Behavior                                                                                                                                                                                                          |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appearance         | Both, this browser         | System, light or dark. Preview immediately.                                                                                                                                                                       |
| Push notifications | Both, this device          | Explain what triggers alerts. Request permission only on **Enable notifications**. Show existing state, a test action when enabled, and recovery guidance if blocked. Hide unavailable actions.                   |
| Tool approvals     | Principal, whole workspace | Show the current policy. Default `destructive` asks before destructive or external actions. `all` also asks before writes and shell commands. Read-only tools remain available. Require explicit **Save policy**. |

Keep the regular settings controls in sync. Never derive a permission change
from a quiz answer. Do not offer settings with no runtime effect.

## Invite teammates

Use the existing **Invite people** dialog after the principal chooses a
writable, shareable thread. Exclude CoS and read-only threads. If none exists,
offer **Create a thread** with an editable title and optional project. Never
seed shared history with the interview. Show the selected thread, its existing
history and linked resource exposure before changing access.

- **Add** grants an existing teammate access immediately. Show who already has
  access. **Create invite link** produces a reusable link for that thread.
  Explain that anyone signed in with the link can join until expiry or
  revocation. Show expiry and **Copy link**. No automatic delivery.
- After copying, show **Link copied** and a path to revoke it in team settings.
  Count a join only when membership is granted. Revoking a link leaves existing
  members in place. Allow another thread selection or **Finish**.
- Recheck access on submit. If the thread changes or disappears, return to
  selection and keep other progress. A clipboard failure offers manual copy
  of the same link. Never create another link on retrying copy.

## Delivery contract

Extend only Shell UI and Shell API. Use the existing session, workspace role,
thread access checks, invite services, approval policy and Studio guide editor.
The following storage and API additions are proposed.

- Store a D1 setup record per user and workspace with flow version, step,
  status, skipped topics, structured draft, confirmed profile and revision.
  A session-scoped `GET/PATCH /api/shell/workspaces/:id/onboarding` reads or
  changes only the caller’s record. Derive identity and role on the server.
  Require current access. Reject unknown fields and unauthorized steps.
- Save submitted replies, the pending question and recent setup actions in the private draft. **Finish later** pauses and exposes **Resume setup**.
  **Finish** marks completion even with skips. **Dismiss** clears unconfirmed
  drafts and stops automatic prompts. Preserve already applied settings,
  published guides and access grants. Expire abandoned drafts after 30 days.
  Store no separate quiz transcript. Keep draft text, profiles and invite
  tokens out of analytics, shared events, audit payloads and MCP listings.
- Add a workspace guide row keyed by workspace with content, name, author and
  revision. Principal-only `GET/PUT/DELETE /api/shell/workspaces/:id/style-guide`
  manages it. Expose the effective guide via a thread-authorized read for
  members. Audit publication and removal by ID and revision. Invalidate cached
  previews without broadcasting guide text.
- Use revision checks for concurrent edits. On conflict show the newer value
  before overwrite. On failure preserve the draft and offer retry or exit.
  Keep setup progress independent of successful side effects. Resuming must
  never replay a grant, invitation, publication or permission request.
- On mobile use a single column, keyboard-visible actions and an inline
  teammate card. Support keyboard navigation, labelled controls, focus on
  the next question and announced save/error states.

## Acceptance and rollout

1. Test first login, invite-first login, direct add, repeat acceptance, workspace
   switches and return from another device. A member cannot fetch another
   profile, publish a guide, change policy or invite through a forged request.
2. Test the Maya path, vague answers, all skips, changed answers and model
   failure. Verify the prompt for a shared run contains no private profile.
3. Publish a company guide, override it in one project, then remove the
   override. Check preview and next-run context at each step, including a
   thread with no project and an inaccessible thread.
4. Check denied push permission, interrupted saves, conflicting tabs, failed
   copy, revoked access and read-only threads. Confirm no duplicate actions.
5. Roll out behind a workspace flag. Start with routing, interview and private
   profiles, then guide inheritance, settings and invite integration. Verify
   desktop and mobile with two accounts before expanding.

Measure activation within 24 hours by role. For principals count a first CoS
or thread request with a completed response. For writable members count a
first contribution. Track read-only visits separately. Compare with workspaces
without onboarding. Track time to first contribution, skips, profile saves,
guide publication, invite creation and distinct joins within seven days.
Use event names, role, step and elapsed time only in funnel telemetry. Derive
join counts from membership records. Investigate any slowdown in reaching
an invited thread before widening rollout.

## Testing plan

### Automated checks

- **Interview unit tests** — exercise both roles with detailed, vague, unexpected
  and empty answers. Check question order, relevance, caps, skip-all, edits that
  invalidate follow-ups, and deterministic recovery from unavailable or malformed
  model output. Test that sensitive input never becomes a shared suggestion.
- **Worker and D1 integration tests** — run migrations against a clean database.
  Use two accounts and a user with different roles in two workspaces. Verify
  session identity, private reads and writes, stale revisions, draft expiry,
  revocation, repeated requests and permission checks at the HTTP boundary.
  Inspect shared agent inputs, events, logs and analytics for seeded private text.
- **Playwright journeys** — use separate signed-in browser contexts. Run the
  principal through signup, interview, guide publication, preferences, invitation
  and first CoS response. Follow the link as a new member, personalize and post
  in the intended thread. Repeat with direct add, expired link and read-only
  access. Reload midway, resume on another device, switch workspaces and check
  an existing user can bypass setup. Cover desktop and mobile viewports and
  manually check the on-screen keyboard on a phone.

### Personalization evaluation

Keep 30–50 fictional personas spanning industries, responsibilities, language
styles and unusual roles. Record known facts, missing context and acceptable
next questions for each. Human reviewers score a follow-up as relevant only
if it asks for missing information that would change the help offered. Report
relevant questions divided by all follow-ups and separately flag missed questions.

Compare the same task before and after setup with the same model and inputs.
Blind reviewers to condition. Score each applicable criterion as pass or fail
and record examples of regressions. Check a landing page for colors and type,
a customer email for voice and avoided words, and a private executive summary
for preferred structure. Repeat with a project override and after clearing
preferences in a fresh conversation. Check for invented facts in every case.

### Release gates and proposed pilot targets

Block release on any private data disclosure, unauthorized mutation, duplicate
access grant or invite on retry, or broken invite destination. Require passing
automated journeys and manual mobile sign-off before expanding the pilot.

| Measure                                                           | Proposed target                          |
| ----------------------------------------------------------------- | ---------------------------------------- |
| Finished setup within 24 hours of starting, by role               | ≥75% principals, ≥85% members            |
| Median active setup time among finishers                          | <5 minutes principals, <1 minute members |
| Relevant follow-ups in the persona evaluation                     | ≥90%                                     |
| Relative lift in first-day activation against a workspace holdout | ≥15%                                     |
| Confirmed privacy violations                                      | 0                                        |

Assign the pilot by workspace. Include all eligible users in activation rates,
including people who skip setup. Report each role separately with sample sizes
and uncertainty. Measure completion and active time using aggregate counters
and elapsed durations without recording answers. Treat the targets as hypotheses
until the first baseline is available.
