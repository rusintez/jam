# Breezy onboarding

**Product proposal · 19 December 2026 · Implemented locally**

**Available locally** — Open **Set up Breezy** or **About me** from the sidebar/profile menu. New principal workspaces can auto-open setup; invited teammates see a welcome card above the thread timeline. The flow includes the adaptive rule-based interview with resumable drafts, private editable profile storage, the guided company style guide builder with publication, appearance/notification/approval preference controls, teammate invitations, and private CoS personalization. AI extraction stays optional and rule-based fallback never blocks setup. See the [testing plan](#testing-plan) for remaining browser/mobile validation.

A principal should leave with a useful first task for their Chief of Staff (CoS),
a company style guide they can see in action, and a clear way to bring someone
into the work. A teammate should land in the thread they came for and be able
to contribute immediately. Neither person has to finish setup to use Breezy.

## First five minutes

| Moment         | Principal                                                                                                                                         | New teammate                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Arrive         | First visit to a newly owned workspace opens “Make Breezy yours” with **Get started** and **Go to workspace**.                                    | After accepting an invite or opening a thread they were added to, show “Welcome to [thread]” above the timeline. Keep the thread usable. |
| Get acquainted | Ask what they want to get done, then follow the most useful detail. Aim for under two minutes.                                                    | Explain who can read the conversation and what the member can do. Offer **Personalize** or **Jump in**. Aim for under a minute.          |
| Set defaults   | Review a private profile, create a shared company guide, then choose personal and workspace settings.                                             | Review personal settings and, if available, see the style rules for this thread.                                                         |
| Collaborate    | Choose a thread and invite people, or skip.                                                                                                       | Offer a suggested first message in the current thread. In read-only threads, offer **Read thread** only.                                 |
| Start work     | **Start with CoS** opens an editable draft based on the goal. **Open shared thread** goes to the selected thread without copying private answers. | **Use draft** fills an empty composer. The member decides whether to send. Preserve any existing draft.                                  |

Always resolve the requested route and server permissions first. Someone joining
via Google may also receive a personal workspace. Finish invite acceptance and
open the shared thread first. Offer principal setup only when they visit their
own workspace. Preserve deep links, including message anchors. Failed, revoked
or expired invites stay in the existing invite recovery flow.

Show setup once per person per workspace. Later thread invitations go straight
to the thread. Existing users get an optional **Set up Breezy** menu item at
launch. No forced tour. Show the workspace name and audience on every step.

## The interview

Use one question at a time with suggested answers, free text, **Back**,
**Skip** and **Review now**. Show “Up to 4 questions” for principals and
“Up to 2” for members. Let a detailed first answer finish the interview.
Explain before the first answer what gets saved and where it will be used.

**Principal opener** — “What’s one thing you’d like Breezy to take off your
plate this week?” Offer team updates, client deliverables, planning, research,
and a write-in. **Member opener** — “What are you here to help with?” Offer
review, create, coordinate, catch up, and a write-in.

Choose each follow-up from a small question bank. First fill gaps that change
the first task, then learn about recurring work. Use only answers from this
setup session. Never mine other threads or infer a job title from an email.

| What Breezy knows                      | Next question                                  | How the answer changes the experience                                 |
| -------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------- |
| Goal is broad, e.g. “marketing”        | “What would you like to have ready by Friday?” | Select a concrete deliverable for the first draft.                    |
| Deliverable is clear, audience missing | “Who will read the launch brief?”              | Tailor the draft to customers, leaders, or another audience.          |
| Goal and audience are clear            | “Which part is yours to own?”                  | Record the person’s responsibility and focus help there.              |
| Responsibility is known                | “What would make this easier next time?”       | Capture one repeatable preference, e.g. surface missing decisions.    |
| Member selects review                  | “What should your review focus on?”            | Offer a draft asking about accuracy, tone, risks, or their own focus. |
| Member selects catch up                | “What do you need first?”                      | Suggest asking for decisions, open questions, or next steps.          |

For other member paths ask what they plan to deliver or coordinate. On a skip,
drop that topic for the session. With no usable goal, offer a role question
once, then review. Stop at the cap or when no useful gap remains. Backtracking
recomputes dependent questions and flags stale suggestions for removal.

Use structured choices directly. For free text, optionally extract explicit
facts into the same fields with a bounded, tool-free model call. Validate the
result against allowed fields. If unavailable, retain the typed answer in
the draft and offer the next applicable fixed question. Never require a model
response to proceed.

### Worked example

> **Breezy** — What would you like to take off your plate this week?
>
> **Maya** — I run operations. I put together the founders’ Friday update.
>
> **Breezy** — What would make that update easier next time?
>
> **Maya** — Pull out decisions they need to make. I waste time chasing those.

Go straight to review. Show editable facts “Runs operations” and “Prepares a
Friday update for founders” plus “Lead with decisions needed.” Preview the CoS
draft **“Help me prepare Friday’s founder update. Ask me for the relevant
notes, then list decisions needed before the progress summary.”** Do not create
a schedule, access files, or send anything.

If a member picks **Review → Risks**, suggest **“Which launch risks still
need a decision? I can review those first.”** Label it “Visible to everyone
in this thread when sent.” Never auto-post a welcome message as the user.

## What Breezy remembers

On **Review what Breezy learned**, let the user edit or remove each suggestion
and explicitly **Save profile** or **Discard**. Show a preview of the next
draft as they edit. Keep personal context separate from company guidance.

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

The principal sees **“How should work from [workspace] look and sound?”**
Offer **Start with a preset**, **Paste a guide**, **Build one together** and
**Later**. Reuse Studio’s preset picker and editable DESIGN.md format.
“One company” means one workspace in this release. No cross-workspace sync.

1. Ask for company name, audience, three voice traits, words to use or avoid,
   and an optional example of good writing. Offer optional brand colors, type,
   spacing and component rules. Leave unknown details out.
2. Turn those inputs into editable Markdown with a deterministic template.
   Show a sample announcement and a small branded card beside the rules.
   For example, choosing “plain, direct” and avoiding “leverage” changes
   “Leverage our new dashboard” to “See your weekly numbers in one place.”
   Render safe Markdown and validated style values only.
3. **Publish to [workspace]** explains that collaborators in applicable threads
   can see the guide and its output. Warn against putting confidential notes
   in it. Save only after confirmation. Keep an unpublished draft private.
4. In Workspace settings, let the principal edit, preview, replace or clear
   the default. Show which projects have their own guide. A project DESIGN.md
   fully overrides the default. Clearing that override restores inheritance.
   Unassigned threads use the workspace default. With neither, keep today’s
   behavior. Never copy the default into project records.
5. Show **Project**, **Company** or **No guide** in thread context. Resolve
   the same guide for preview and each new agent run. Apply voice to company
   writing and visual rules to design work. Treat guide text as content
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
- Save on each Next. **Finish later** pauses and exposes **Resume setup**.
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
