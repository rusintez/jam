# Shell UI: shadcn / AI Elements roadmap

## Current foundation

`packages/shell-ui` now owns copied shadcn Base (`base-nova`) components built on
Tailwind CSS v4 and Base UI. The shell's remaining `@ui-sdk/*` usage is state and
composition (`@ui-sdk/core`, primitives), not rendered UI controls.

Ported component set:

- Layout/overlay: `Sidebar`, `Sheet`, `Dialog`, `AlertDialog`, `Tooltip`
- Inputs/forms: `Button`, `Input`, `Textarea`, `Checkbox`, `Select`, `Field`,
  `Label`, `Separator`
- Navigation/data: `DropdownMenu`, `Collapsible`, `ScrollArea`, `Avatar`
- Feedback/presentation: `Badge`, `Spinner`, `Empty`, `Skeleton`, `Kbd`

All existing shell call sites for Button, Input, Textarea, Checkbox, Field,
Dialog, DropdownMenu, Select, Collapsible, ScrollArea, Avatar, Separator and
Tooltip use the shadcn components. `AlertDialog`, `Badge`, `Spinner`, `Empty`
and `Kbd` are ported and available for the follow-up migrations below.

The shell now uses the **native shadcn theme** in `tailwind-theme.css`
(`:root` + `.dark` semantic tokens, Tailwind `@theme inline` mappings,
Geist font variables, shell radius/typography/overlay/shadow tokens). The
`@ui-sdk/core` CSS theme (`layer.css`/`web.css`) is no longer loaded; the
remaining `@ui-sdk/core` JS is state/primitives only. Shell CSS consumes the
shadcn tokens directly (`--background`, `--foreground`, `--muted`,
`--border`, `--radius`, `--font-sans`, etc.). Tailwind preflight sits in the
`base` layer with utilities above it.

## AI Elements inventory and Shell mapping

AI Elements are source-copied compositions, not a package. They assume the
shadcn Base primitives we now have. Breezy should keep its own thread transport
and event model instead of adopting the AI SDK transport.

| AI Element           | Shell mapping                                    | Backend/data need                                                                                                                 | Phase |
| -------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **Chat**             | `ThreadView`/`ThreadTimeline` conversation shell | Existing messages/runs; adapt to Message Scroller while preserving day grouping, lazy history and 60fps virtualization            | M1    |
| **Message**          | `MessageItem` + `MessageParts` + `RunCard`       | Existing `IThreadMessage`; map user/agent/system roles and file/markdown parts                                                    | M1    |
| **Prompt Input**     | `ThreadComposer`                                 | Existing upload + send; adopt attachment, paste/drop and queue hooks; keep mobile keyboard/pill behavior                          | M1    |
| **Reasoning**        | `ThoughtPart` / streaming thought parts          | Existing `thought` parts and streaming statuses                                                                                   | M1    |
| **Chain of Thought** | `ActivityGroup` / run trace summary              | Existing thought/tool step ordering; expandable step trace                                                                        | M1    |
| **Tool**             | `ToolPart`                                       | Existing `tool` parts, call ids, input/output, status; add structured input/output schema where available                         | M1    |
| **Terminal**         | Tool calls for `sandbox_exec`                    | Streamed stdout/stderr chunks and exit code from sandbox tool events                                                              | M1    |
| **Confirmation**     | `ApprovalPart` + durable approval flow           | Existing `approval_request` signal, risk/redacted args, approve/deny route and audit                                              | M1    |
| **Suggestion**       | Empty-thread / CoS starter prompts               | Static prompt sets initially; later derive from project/thread context and recent activity                                        | M1–M2 |
| **Sources**          | Web search/fetch citations under replies         | Structured citation records attached to `web_search`/`web_fetch` tool results instead of flattened text                           | M2    |
| **Inline Citation**  | Markdown inline citation markers                 | Reference IDs from Sources; markdown renderer link/preview integration                                                            | M2    |
| **Context**          | Thread/composer context usage meter              | Persist per-run token usage/context window (`input`, `cacheRead`, `totalTokens`) and expose in snapshots                          | M2    |
| **Model Selector**   | Composer/thread model + thinking-level menu      | Per-workspace/thread `model` + `thinkingLevel` settings; map to DeepSeek flash/pro and available levels; propagate to ThreadAgent | M2    |
| **Plan**             | Plan-mode approval card                          | Plan-mode state machine + persistent plan steps; approval gate before mutating tools                                              | M2–M3 |
| **Queue**            | Agent todo steps + scheduled jobs                | Persistent run/plan queue state and ordered completion status; map schedules/reminders into a separate queue view                 | M2–M3 |
| **Task**             | Run/plan step progress                           | Steps with status, duration and failure; derive from RunCard parts or explicit plan events                                        | M2–M3 |
| **Subagent**         | CoS delegation / child agent runs                | Parent-child run/thread relationship, delegated task description, nested trace and result summary                                 | M3    |
| **Checkpoint**       | Conversation checkpoint/restore                  | Persist named checkpoints (message seq + run state) and a restore/branch operation; append event so clients sync                  | M3    |
| **File Tree**        | Context panel / workspace files                  | Existing sandbox file listing/diff; show changed files per run and open preview/download                                          | M3    |
| **Test Results**     | Test command output in tool runs                 | Parse common runner output (node:test/vitest/pytest) into suites, pass/fail counts and failure details                            | M3    |
| **Stack Trace**      | Failed tool error details                        | Parse stack frames from sandbox errors; fallback to raw output when parsing fails                                                 | M3    |

## Implementation status

### M1.1 — completed

- Ported and wired: **Suggestion** (empty-thread starter prompts fill the
  composer), **Confirmation** (approval cards and Approve/Deny actions),
  **Reasoning** (thought cards with manual toggle and streaming shimmer),
  **Chain of Thought** (activity-group container), **Tool** (tool headers,
  input/output blocks with status badges) and **Terminal** (ANSI-stripped
  `sandbox_exec` output with copy action).
- Added shadcn `Alert` for Confirmation and `ai-elements.css` for shimmer,
  chevrons, suggestions and compact AI Elements overrides.
- Existing durable approvals, redacted args, audit behavior, tool output
  fallbacks and mobile composer behavior remain intact.

### M2.1 — completed

- Added optional `sources` (`url`, `title`, `snippet?`, `publishedAt?`) on
  tool parts in contracts. `pi-parts` extracts structured sources from
  `web_search` (`details.output.items`) and `web_fetch` (`details.output`),
  keeps plain-text fallback for old/failed/unsupported results, and ignores
  non-HTTP URLs.
- Ported AI Elements **Sources** and **Inline Citation** (hover-card variant
  adapted without the Carousel dependency).
- Agent replies aggregate deduplicated sources from all tool parts, render a
  collapsible `Used N sources` section under the reply, and enrich matching
  markdown links with inline citation badges + hover source cards.
- Added system guidance to cite web results as markdown links.

### M2.2 — completed

- Ported **Context** primitives (`Context`, `ContextTrigger`, `ContextContent*`,
  usage rows) from AI Elements, adapted without `ai`/`tokenlens`.
- Captured `ITokenUsage` from the latest assistant message on each run
  (`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`,
  `reasoningTokens`, `totalTokens`, `costUsd`, `modelId`, `contextWindow`).
- Persisted optional usage on `IThreadRun`, broadcast it in terminal run events,
  and folded it into live runs. Context panel now shows an inline usage meter
  with input/output/reasoning/cache breakdown, model and cost; hidden when no
  usage exists yet. Old runs remain valid because the field is optional.

### M3.4 — completed

- Ported AI Elements **Stack Trace** (`StackTrace`, header/error/actions,
  copy button, expand button, content, frames) adapted to Base UI Collapsible
  - shell theme tokens.
- Added pure `parseStackTrace` parser supporting:
  - V8/Node `Error: message` + `at fn (file:line:col)` and `at file:line:col`
    frames, ANSI stripping, internal-frame detection;
  - Python traceback `File "path", line N, in fn` frames + exception lines;
  - `sandbox_exec` JSON `{exit, stdout, stderr}` envelopes.
- `sandbox_exec` details now render structured Stack Trace on error output with
  a copy action and **Raw output** fallback; Test Results keeps precedence when
  test output is present; ordinary output stays Terminal.
- Added parser tests for V8, Python, sandbox envelope/ANSI and non-stack output.

### M3.3 — completed

- Ported AI Elements **Test Results** (Collapsible suites, summary badges,
  progress bar, test rows, error blocks) adapted to Base UI Collapsible and
  shell CSS.
- Added pure `parseTestResults` parser supporting:
  - Vitest summary/suites/cases (`Tests N passed ...`, `Duration`, `✓/×/↓`,
    `→` failure notes);
  - pytest verbose + summary lines (`PASSED/FAILED/SKIPPED`, `FAILED ... - err`,
    `=== ... in Xs ===`);
  - node:test TAP and spec reporters (`ok/not ok`, `✔/✖/﹣`, `#`/`ℹ` counts).
- Unwraps `sandbox_exec` `exit/stdout/stderr` envelopes before parsing; strips
  ANSI colors; returns `null` for ordinary command output.
- `sandbox_exec` tool details now render structured Test Results when parsed,
  with a **Raw output** collapsible keeping the full terminal output available;
  parse failure leaves the existing Terminal unchanged.
- Added parser tests across vitest, pytest, node:test, wrapped output and
  fallback.

### M3.1 — completed

- Sandbox `sandbox_write`/`sandbox_delete` results now carry optional
  `changedFiles` metadata (`path`, `change`, `sandboxId`, `sandboxName`) into
  persisted tool parts and live slots.
- Added `GET /api/shell/workspaces/:workspaceId/sandboxes/:sandboxId/file?path=...`
  (principal-only, 200k-char truncation with `truncated` flag) and HTTP
  transport `readWorkspaceFile`.
- Ported AI Elements **File Tree** (adapted to Base UI Collapsible, no Radix
  `asChild`) and added a **Changed files** context-panel section grouped by run,
  with merged per-path status (A/M/D), folder tree, principal-only preview
  dialog, copy, and download. Deleted files and members show the tree without
  read actions; raw errors remain visible in the section/dialog.
- Added pure changed-file grouping/tree helpers and backend/UI tests.

### M2.5 — completed

- Added context-aware starter suggestions for empty threads:
  - regular threads prioritize linked resources, project, and thread title;
  - CoS threads use inbox count, projects, and resources, with workspace fallbacks.
- Added CoS follow-up suggestions after agent replies when idle, derived from
  active/completed plan state, response shape, mentioned projects, inbox count,
  and follow-up wording; hidden during active runs or after user messages.
- Suggestion clicks now submit directly through the existing optimistic
  `sendMessage` route (`useShellSend` accepts an optional text override) rather
  than only filling the composer.
- Added `suggestions` engine helpers/tests and mobile/desktop suggestion styling.

### M2.4 — completed

- Added persistent per-thread plans (`thread_plans`, migration `0017`):
  `IThreadPlan`/`IPlanStep` contracts with proposed/active/completed/rejected/
  cancelled states and optional `plan` on thread snapshots + `plan.updated`
  thread events.
- Added agent tools:
  - `propose_plan(explanation?, steps[])`: always principal-gated through the
    durable approval signal; creates a proposed plan before sleeping, activates
    on approval, marks rejected/cancelled on denial/expiry/cancellation.
  - `update_plan_step(stepId, status)`: updates active plan progress
    (pending/in_progress/completed), completes the plan when all steps finish.
- Added plan audit events (`thread.plan_proposed`, `thread.plan_approved`,
  `thread.plan_rejected`, `thread.plan_step_updated`), workspace/thread cleanup
  and system prompt guidance.
- Ported AI Elements **Plan**, **Task** and **Queue** (+ shadcn `Card`) and
  added a thread plan card: proposed plans render as Plan with principal-only
  Approve/Deny; active/completed plans render as Task with Queue step
  indicators; plan approvals do not duplicate the generic approval card.
- Added plan reducer/helper tests and backend plan contract/approval tests.

### M2.3 — completed

- Added workspace default and per-thread model/thinking overrides:
  `workspaces.default_model_id`/`default_thinking_level` and
  `threads.model_id`/`thinking_level` (migration `0016`).
- Supported models: DeepSeek V4.1 Flash (low/high/max) and DeepSeek V4 Pro
  (high/max); thread overrides win over workspace defaults, which win over
  `DEEPSEEK_MODEL` and the Flash/low fallback.
- ThreadAgent resolves settings per run and configures the pi-durable
  conversation (`model`, `thinkingLevel`) before generation; usage records the
  active model.
- Added `setThreadModel` / `setWorkspaceModel` services and routes with
  principal checks, workspace/thread events and audit entries.
- Migrated AI Elements **Model Selector** to the Base UI pattern (one
  icon-only DropdownMenu + InputGroupButton in the composer footer, combining
  model and thinking groups) with live thread updates, plus a Default model
  section in Account settings.
- Added model helpers/types/tests and a missing layout fix for two-field
  settings selects.

### M1.2 — completed

- Ported **Message** primitives (`Message`, `MessageContent`, `MessageActions`,
  `MessageAction`, `MessageResponse`, `MessageToolbar`) and wired user/agent/
  scheduled messages through them while preserving existing bubbles, markdown,
  widgets, image preview, attachments and day grouping.
- Ported **PromptInput** subset (`PromptInput`, `PromptInputBody`,
  `PromptInputHeader`, `PromptInputFooter`, `PromptInputTools`,
  `PromptInputTextarea`, `PromptInputButton`, `PromptInputSubmit`) and wired
  the composer to it. Kept uploads, autosize, Enter submit, Shift+Enter newline,
  IME handling, pill styling, read-only state and mobile keyboard behavior.
- **Conversation / Chat** remain deferred: the existing timeline uses the
  ui-sdk virtualizer with lazy history and scroll anchoring, while upstream
  Conversation uses `use-stick-to-bottom` and AI SDK message types. Replacing it
  would risk 60fps/mobile regressions without adding product value yet.

## Milestones

### M1 — Chat vocabulary without backend changes

Goal: all thread rendering uses AI Elements messaging vocabulary while the wire
protocol stays unchanged.

1. Port `Message`, `Bubble`, `Attachment`, `Message Scroller`, `Trace`, `Code
   Block`, `Marker`, `Reasoning`, `Chain of Thought`, `Tool`, `Terminal`,
   `Confirmation`, `Suggestion`, `Input Group` and `Empty` as source-copied
   components under `src/components/ai-elements/`.
2. Map `IThreadMessage` parts into Message/Bubble/Attachment; map `MarkdownPart`
   to Code Block/markdown; map file parts to Attachment.
3. Replace `RunCard` internals with Trace/Reasoning/Chain of Thought; keep
   `RunCard` framing and run status.
4. Replace `ToolPart` with Tool/Terminal; keep raw input/output fallback.
5. Replace `ApprovalPart` with Confirmation; keep the existing approve/deny
   request, durable signal, redacted args and audit.
6. Migrate ThreadComposer to Prompt Input with existing upload/send logic,
   preserving the mobile pill, auto-resize, Enter handling and upload state.
7. Keep `ThreadTimeline` virtualization. Only move to `Message Scroller` after
   confirming lazy pagination, day dividers, scroll anchoring and 60fps still
   hold under a long thread benchmark.

Acceptance: no change to backend contracts/signals; existing thread browser
smoke and FPS benchmark remain green.

### M2 — Useful agent context and controls

Goal: users see why the agent did something and can control how it runs.

1. **Sources + Inline Citation**: enrich `web_search`/`web_fetch` tool results
   with structured `sources` (url, title, snippet, publishedAt); render under
   replies and link inline references; keep plain-text fallback for old
   messages.
2. **Context**: record usage already produced by pi-ai runs (or compute from
   snapshot metadata) and render a Context usage card/meter in the run/context
   panel.
3. **Model Selector**: add workspace/thread model and thinking-level settings;
   ThreadAgent reads those instead of env-only defaults; show current model in
   composer/header.
4. **Task + Queue + Plan**: introduce persistent plan steps and plan-mode
   approval. Render active plan steps as Task/Queue; use Plan for proposed
   steps awaiting approval; keep approvals principal-only.
5. **Suggestion**: add context-aware starter prompts for empty threads and CoS
   follow-up suggestions; suggestions submit through existing message route.

Acceptance: existing threads remain readable; new fields are optional in the
contracts; model/plan changes are auditable.

### M3 — Deeper run introspection

Goal: agent work is observable beyond the final assistant bubble.

1. **File Tree**: derive changed files from sandbox tool calls (or a task diff
   event) and show a File Tree/run diff section in the context panel.
2. **Subagent**: add parent/child run metadata when CoS delegates or when a
   thread spawns a child task; render nested Subagent traces in the timeline.
3. **Test Results**: parse test tool output into suites/cases; show counts and
   failure details with raw fallback.
4. **Stack Trace**: parse common stack traces from errors; render frames with
   source paths/line numbers and copy action.
5. **Checkpoint**: store checkpoint rows keyed by thread/message seq with a
   label; expose create/restore actions (append-only thread events) and branch
   semantics without breaking existing message ordering.

Acceptance: structured views never hide raw tool output on parse failure;
restores are additive and reversible through history; mobile layouts stay compact.

### M4 — Consolidation and polish

- Replace custom `shell-pill`/`shell-spinner`/empty-state markup with Badge,
  Spinner and Empty where visual parity is confirmed.
- Adopt Kbd for shortcut hints and Input Group/Button Group for composer
  controls where they reduce custom CSS.
- Move any remaining custom overlay/scroll behavior onto shadcn primitives.
- Evaluate `@shadcn/helpers/ai-sdk` only if Breezy later adopts AI SDK
  transports; it is not required for presentational AI Elements.

## Guardrails

- Keep `ThreadAgent` signal/approval durability and audit behavior intact.
- Keep approval cards principal-only; never move permission checks into
  presentational components.
- Preserve lazy message paging, day grouping, scroll anchoring and 60fps target
  when introducing Chat/Message Scroller.
- Keep mobile keyboard visualViewport sizing, safe areas and gesture behavior.
- New backend fields must be additive and optional for older snapshots.
- Every AI Element copied in needs tests around its data mapping and parsing
  fallbacks; avoid tests tied to incidental markup.
