# Agent evals

`@uikit/evals` checks that the board copilot actually calls the right tools and
follows the prompts, skills, and workflows we ship. It runs the real agent
composition — `SYSTEM_PROMPT`, `BOARD_SKILLS`, and every registered tool
schema — through `@earendil-works/pi-durable`'s harness, then inspects the
recorded tool calls and arguments.

## Commands

```bash
# Deterministic checks (no model key, part of bun run test)
bun run --filter @uikit/evals test
bun run --filter @uikit/evals typecheck

# Live model evals (defaults to DeepSeek; needs DEEPSEEK_API_KEY)
bun run --filter @uikit/evals eval

# Run against another configured provider/model
EVAL_PROVIDER=google EVAL_MODEL=gemini-3.5-flash-lite \
  bun run --filter @uikit/evals eval

# Filter scenarios (Vitest -t matches category/id/title)
bun run --filter @uikit/evals eval -- -t "workflow/launch-flow"

# Opt-in live image generation through the real generate_image tool
EVAL_PROVIDER=google EVAL_MODEL=gemini-3.8-flash \
  bun run --filter @uikit/evals eval:image
```

`packages/api/.dev.vars` is read for `DEEPSEEK_API_KEY` / `GEMINI_API_KEY` when
the environment variable is absent. Never commit that file. Use
`EVAL_THINKING_LEVEL` to override the agent's default `low` thinking level.

## What is evaluated

| Kind       | Purpose                                                                                             | Required coverage                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `tool`     | A user prompt causes the intended tool to be called with the right arguments.                       | Every registered tool has at least one scenario, or is listed in `AUXILIARY_TOOLS` with a reason. |
| `skill`    | The agent activates the right skill (`activate_skill`) and follows it with the right tools/actions. | Every entry in `BOARD_SKILLS` is asserted by at least one scenario.                               |
| `workflow` | End-to-end user goals spanning several tools/skills, including multi-turn flows and no-tool chat.   | Add one for every product workflow we expect users to rely on.                                    |

The catalog gate in `packages/evals/tests/catalog.test.ts` fails when a tool or
skill is added without a scenario, when scenarios duplicate an ID, or when a
required scenario is removed. The tool/skill list is read from the same
registry the agent uses, so coverage cannot silently drift.

## Environment and determinism

- Agent composition is imported from
  `@uikit/api/agent/eval-surface` (the production `SYSTEM_PROMPT`,
  `BOARD_SKILLS`, `createAgentTools`, and board-wire builder).
- Tool implementations are fixture-backed: `edit_board` uses the real action
  validation (`zAgentActions`), board-sense tools read a deterministic fixture
  board, web search/fetch use deterministic fixture sources, and side-effect
  tools (`shell`, images, subagents) return fixed results. This tests model tool
  selection without paid image calls, network access, R2, D1, or Sprites.
- The model and its real provider are live. Results are model-specific; run the
  suite for the model used by the agent you are changing.

## Checks

Scenarios declare `expect` checks in `packages/evals/src/types.ts`:

- `tools`: each named tool must be called at least once.
- `toolSequence`: named tools must appear in order (other calls may interleave).
- `forbiddenTools`: named tools must not be called.
- `noTools`: no tool calls at all (casual chat).
- `noToolErrors`: no tool result may have `isError`.
- `toolArgs`: per-tool predicate over the recorded arguments.
- `skill`: `activate_skill` must be called with that `name`.
- `actions`: `edit_board` actions must contain the expected action `type`
  (optionally matching `where`).
- `finalText`: regex match against the final assistant text.

## Adding or changing agent behavior

1. Change the prompt, skill, or tool definition in `packages/api/src/agent/`.
2. Add/update the matching scenario in
   `packages/evals/scenarios/{tools,skills,workflows}.ts`. Prefer a natural
   user request; only name a tool when the user explicitly asks for that tool
   (for example `shell` or `start_preview`). For skill scenarios, make the task
   match the skill's scope so activation is unambiguous.
3. Run the deterministic gate:

   ```bash
   bun run --filter @uikit/evals test
   ```

4. Run the affected live scenario(s):

   ```bash
   EVAL_PROVIDER=deepseek EVAL_MODEL=deepseek-flash \
     bun run --filter @uikit/evals eval -- -t "<scenario id>"
   ```

5. Inspect the failure trace: it lists every tool call and argument, the final
   reply, token/cost usage, and any provider failure detail. If a tool was not
   called, fix the scenario prompt if it was ambiguous; if it is a real routing
   miss, improve the system prompt, tool description, or skill description,
   then re-run.
6. Run the full live suite for the target model before merging prompt/tool
   changes.

## Scenario template

```ts
{
  id: "workflow-example",
  title: "What the user is trying to do",
  category: "workflow",
  prompt: "Natural user request",
  // Optional: turns: ["First turn", "Follow-up turn"]
  // Optional: board: custom board snapshot, selected: ["sticky-1"]
  expect: {
    tools: ["search_images", "insert_image"],
    toolSequence: ["search_images", "insert_image"],
    toolArgs: {
      search_images: args => typeof args.query === "string",
    },
    skill: "board-images",
    actions: [{ type: "add_image" }],
    forbiddenTools: ["shell"],
    noToolErrors: true,
    finalText: /added/i,
  },
}
```

## Adding a new tool or skill

- A new tool must have a schema + executor in the API, a scenario whose
  `expect.tools` names it, and a routing check if it overlaps another tool
  (for example image search vs icon search vs future image generation).
- A new skill must be added to `BOARD_SKILLS` and get a `skill` scenario that
  both activates it and asserts the downstream workflow.
- Truly auxiliary tools belong in `AUXILIARY_TOOLS` in
  `packages/evals/src/coverage.ts` with a written reason.
- Do not weaken an assertion to make a scenario pass when the real behavior
  regressed; report the failure and fix the agent or the prompt.

## Image generation

`generate_image` is wired to the Gemini Nano Banana 3 Interactions API
(`packages/api/src/image-gen/`). It generates or edits an image, stores the
bytes in R2, and emits an `add_image` action. Deterministic scenarios cover:

- text-to-image → `generate_image` → `add_image`
- board image references (`referenceIds`) and composer attachment references
  (`referenceAttachmentIds`, IDs listed in the user message)
- transparent PNG requests (`transparent: true`)
- 4K/8K requests and PNG output limits (1K/2K PNG; 4K/8K JPEG)
- missing-key and safety-block tool errors: the agent reports the error and
  emits no `add_image` actions
- skill flow (`skill/board-images-generate`)

Error-path unit tests live in `packages/api/tests/image-gen.test.ts`. The live
check runs the real agent → real tool → real Gemini API → in-memory R2 path:

```bash
EVAL_PROVIDER=google EVAL_MODEL=gemini-3.8-flash \
  bun run --filter @uikit/evals eval:image
```

It requires `GEMINI_API_KEY` (read from the environment or
`packages/api/.dev.vars`) and asserts that an `add_image` action with an
`/api/assets/...` source is emitted and that valid PNG/JPEG bytes are stored.
`bun run test` skips it unless `EVAL_LIVE_IMAGE=1`.

When extending image generation, keep the catalog coverage green and add
scenarios for any new option or failure mode.

## CI and cost

- `bun run test` runs only deterministic checks (`packages/evals/tests`), so CI
  needs no model keys and incurs no model cost.
- Live evals call the configured provider and cost tokens. Run them on demand
  for the target model, or as a scheduled job with a dedicated key; keep
  prompts short and `maxTurns` low.
