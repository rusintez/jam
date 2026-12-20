# Breezy onboarding v2 — set up your workspace

**Implemented locally · 20 December 2026** · [Version 1](onboarding-spec.md) data/API remains preserved; the wizard UI is replaced.

## First payoff

**Turn rough notes into a useful first draft in a thread the owner can keep working in.** Open the ordinary app immediately. Put four optional shortcuts in the sidebar. Someone who already knows what to do can ignore them and still see progress.

For example, Jonathan opens **Start a thread**, names it “January launch” and lands in the composer. A small **Help me start** action inserts an editable sentence.

> Turn these notes into a launch plan. Pull out next steps and flag any decisions we still need to make.

He pastes notes, edits and sends once. Breezy replies in that thread. Jonathan can invite a colleague straight from it. Creating the thread and issuing an invite have already advanced setup, even if he used the command palette and thread header for both. He can return next week to organize projects or set up his company brand.

Keep the starter contextual to the thread title when possible. Offer one plain-language fallback. Never replace a draft, send automatically, ask for profile information first or require a project, connection or invitation to get a reply.

## What appears in the sidebar

Use the compact card from the reference above the account menu. **Set up your workspace** is the only heading. A progress ring, “2 of 4” and a chevron stay visible when collapsed. No onboarding page, setup chat, progress overlay or final confirmation.

- Keep rows in a stable order. Check and strike through completed rows. Use a short hint under the first open row. Only one row needs extra space.
- Each of the four checklist rows is a shortcut. The circle reports status. Clicking it does the same thing as clicking the label. Nothing needs a manual tick. A successful action updates the card quietly and leaves the person where they were working.
- **Hide** removes the card indefinitely. **Workspace setup** in the account menu and command palette restores it with current progress. Collapse and Hide survive sign-out, device changes and time away. No countdown, reminders or unread badge.
- **Skip for now** in the row menu sets aside an irrelevant task, such as inviting someone in a solo account. Move it under **Skipped** with **Restore**. Exclude skips from the count and never award a check for skipping. A real success supersedes a skip.
- When no actions remain, collapse to **Workspace ready** or **Setup set aside** if any were skipped. On the next visit keep it in the menu. Later changes can update the facts without automatically reopening the card.
- On mobile use the same card in the navigation drawer. Close the drawer when navigating or opening a dialog. Keep inline choices accessible in the drawer. Announce progress changes without moving focus.

## Actions and destinations

All four actions work in any order. Resolve every destination against the active account and current permissions. A workspace here means the user's Breezy account. Library workspaces are separate computing resources.

### 1. Start a thread

_Give Breezy a task or paste some notes._

Open **New thread** with project optional. After creation, navigate to the new thread and focus its composer. An accessible, active regular thread in this account satisfies the row, including one created elsewhere. Exclude the automatically provisioned private Chief of Staff thread and setup conversations. Reopening a checked row goes to the most recently active eligible thread. Measure the first useful reply separately from creating a container.

### 2. Add a project

_Keep related threads together._

Open **New project** directly. Reveal the saved project in the sidebar and offer the normal **New thread** action with that project selected. Keep existing threads in place unless the owner chooses to move them. An active, visible saved project satisfies the row. A checked row reveals and focuses the most recently used eligible project. No extra project page is needed.

### 3. Set up your company brand

_Give Breezy your website to create a brand guide for Studio._

Open **Account settings → Company style guide** and focus the website field. The only input needed is a public company URL. **Draft my guide** generates brand guidelines and a reusable component library for Studio. Let the owner review, edit and save the company default. If there’s no website or the import fails, offer a preset or let them paste existing guidance.

Check the row when a saved company guide exists in the active account, including one saved before onboarding or from another screen. A preview, failed save or project-only override does not count. A checked row opens the saved guide for editing. Clearing the default reopens the row.

Keep **Use your company’s brand** in Studio as a second way into the same editor. Preserve the Studio draft on return. Saving from either entry point checks the same row and removes the Studio suggestion. Respect existing project overrides.

### 4. Invite a teammate

_Choose a thread to share. They’ll only get access to that thread._

Open **Invite people** for the current eligible thread. Otherwise use the only eligible thread or offer a short picker when several exist. Show the target name before granting access. With no eligible thread, explain “Create a thread to share” and open **New thread**. Continue to **Invite people** only after successful creation and navigation. Cancel clears the pending action. Never invite from a private, archived or read-only thread.

Count another person with access to an eligible thread or a valid join invitation for one. With only a link, show **Invite link ready** and let the owner return to that thread's invite controls. This is evidence of issuing an invitation. Track joining separately. Copying a normal thread URL grants no access and earns no check. An expired or revoked invitation with no other qualifying evidence reopens the row. For a joined teammate, open the shared thread's participants.

## Email placeholders

Below the four actions, show **Connect email** with two muted, non-interactive labels, **Gmail · Coming soon** and **Microsoft 365 · Coming soon**. Keep them visible when the card is expanded. Give each an accessible availability label. Omit check circles, links, keyboard stops and skip controls. Neither placeholder opens Library, requests access or affects progress. Completing the four actions shows **4 of 4**.

When the first provider works end to end, promote **Connect email** to one optional action. Enable only the ready provider and keep the other marked **Coming soon**. Each enabled provider opens its own consent view in **Library → Connectors**. Count one usable authorization for this user in this account. Google sign-in alone never counts. Offer **Reconnect** if the last usable authorization lapses. Never reopen a hidden or finished card when a provider launches.

## Other contextual help

Offer file attachment in the composer, personal preferences in settings and reusable instructions when a user asks Breezy to remember something. No upfront quiz, integration catalogue or additional profile checklist.

## Entry and return

| Person or situation          | Experience                                                                                                                                                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New owner                    | Normal first destination, expanded card with real progress on first render. Starting in the sidebar is optional.                                                                                                                                    |
| Invited teammate             | Open the exact shared thread or message. Show who can see it and offer **Catch me up** or help drafting a reply where permitted. Keep read-only access read-only. No owner checklist or setup detour.                                               |
| Returning owner or deep link | Honor the requested destination and saved visibility. Never interrupt work to resume setup.                                                                                                                                                         |
| Existing account at rollout  | Preserve profiles, preferences, guides, invites and unfinished drafts. Offer the card via the menu for completed or dismissed users. Give in-progress users a way to recover saved answers in settings. Never ask them to repeat completed actions. |
| Account or role change       | Resolve membership again. A person who owns one account and joins another only sees the owner's card in the former. Invalid invitations use normal access recovery.                                                                                 |

## How progress stays accurate

**Save the person's choices. Derive the checks from the product.**

1. Store visibility, collapsed state, skipped action IDs and a revision per workspace and user on the server. Keep them independent of expiring interview drafts. Use a versioned preference update so two devices can merge unrelated edits safely. Persist hiding and skipping even when the user leaves immediately.
2. Return a small authorized setup summary with eligible actions, status and safe destination IDs. Use account facts for projects, threads, the company guide and collaboration. Placeholders require no email status lookup. Once email launches, scope connection status to the current user and account. Never return invite tokens, mail content or another user's authorization. Filter unauthorized actions before counting. Show a neutral loading state until the first summary arrives.
3. Refresh after successful mutations from any surface, including normal dialogs, settings and agent-created work. Invalidate on project, thread, company guide, invitation, team and account changes. Refresh on app load, account switch, reconnect, tab focus and reopening the card. Recheck time-bound grants at expiry. Discard stale responses after switching accounts.
4. Reconcile every row together. Creating a thread while inviting can satisfy two actions. Duplicate events have no effect. If the last qualifying object disappears, the visible card reflects it. Keep a previously hidden or retired card tucked away. Failures and cancellations preserve prior progress.
5. Revalidate the target on click. If it disappeared, refresh and offer the next valid destination or original create action. Avoid automatic writes, redirects to another account and duplicate dialogs. Preserve composer drafts through navigation and consent returns.

Use existing Shell actions for New thread, New project and Invite people. Reuse the account route builders for `/a/:accountId/threads/:threadId` and `/a/:accountId/settings`. Add company guide section focus, project preselection and invite continuation after thread creation. Reserve `/a/:accountId/library?category=connectors` for the future email action. Keep the setup summary independent of any one screen's loaded or paginated list.

## Delivery and testing plan

1. **Validate the journey first.** Test the sidebar with a new owner, someone who already has work, a solo owner and an invited teammate. Ask them to turn notes into a draft, invite from a thread, set up a brand using a URL, leave and return, and find a hidden card. Observe whether anyone looks for a manual checkbox, thinks setup is mandatory or mistakes an invite link for a joined colleague.
2. **Ship the core behind a flag.** Build the authorized summary, persisted preferences, sidebar, four action paths and both email placeholders. Preserve old data and deep links. Test migration and rollback before switching entry points. Deliver the Studio suggestion independently.
3. **Future email release.** Verify consent, a real authorized use, cancellation, wrong-account returns, revocation and reconnect before including each provider. Enabling a provider must never resurface a hidden or finished card.

| Test layer               | Release checks                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                     | Eligibility and counts for zero to four rows, skips and restores, saved versus draft guides, archived or deleted records, expired invitations and role changes.                                                                       |
| API and live updates     | Pre-existing work counts immediately. Two users share account facts and keep private choices and email separate. Two devices converge after concurrent edits, reconnect, duplicate events and delayed responses.                      |
| End to end               | Complete each action from the card and elsewhere. Verify exact destination, focus, persisted result and updated count without reload. Cancel and retry. Test inviting first, multiple threads, revoked targets and an existing draft. |
| Company brand            | Test URL import, failed import, preset and paste fallback. Save from settings and Studio, verify cross-device progress and reuse in a new Studio asset, then clear the default. Keep project overrides intact.                        |
| Email placeholders       | Verify both provider names and “Coming soon” are accessible. No focusable buttons, navigation, consent prompts or provider requests. The four actions can reach 4 of 4.                                                               |
| Accessibility and mobile | Keyboard navigation, meaningful status labels, visible focus, drawer and dialog transitions, narrow screens, large text and touch targets. Verify that updates never steal the composer focus.                                        |

**Measure usefulness.** Compare time to first real reply and the share of new owners who use a result through a follow-up, copy or save against version 1. Track successful actions from both the checklist and elsewhere, failed destinations, hides, restores and actual teammate joins. Keep event data free of message text, addresses and credentials. Treat checklist completion as a diagnostic. A solo owner can have a successful first day with one check.
