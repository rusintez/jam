import { DurableObject } from "cloudflare:workers";
import { z } from "zod";
import type { Context } from "@earendil-works/chord/context";
import type { UserMessage } from "@earendil-works/pi-ai";
import {
  createRegistry,
  defineExtension,
  hook,
  Harness,
  ToolTask,
  type HookApi,
  type SignalResult,
  type SignalState,
  type TaskId,
  type ToolHookCall,
} from "@earendil-works/pi-durable";
import {
  Lifecycle,
  type LifecycleJob,
  type LifecycleJobContext,
} from "agents/lifecycle";
import {
  PiHarness,
  skills as piSkills,
  type PiSubmitOptions,
} from "agents/harness/pi";
import { webSearchTool } from "agents/websearch/pi";
import { webFetchTool } from "agents/webfetch/pi";
import { createShellWebSearchSource } from "../web/search";
import type {
  IApprovalPart,
  IArtifactType,
  IBoardSnapshot,
  IFilePart,
  ISchedule,
  IScheduleInput,
  IScheduledJobPayload,
  IPlanStep,
  IThreadEvent,
  IThreadMessage,
  IThreadPlan,
  IThreadSnapshot,
  IWorkspaceEvent,
} from "../contracts";
import {
  AGENT_AUTHOR_NAME,
  AGENT_AUTHOR_USER_ID,
  zApprovalDecisionInput,
  zArtifactComment,
  zScheduleInput,
  zThreadSuggestions,
  zThreadResourceLink,
  zUpdatePlanStepInput,
} from "../contracts";
import {
  APPROVAL_TTL_MS,
  ApprovalSignal,
  approvalArgsKey,
  approvalArgsPreview,
  approvalIdFor,
  approvalPartOf,
  approvalPolicyFor,
  getApprovalRecord,
  isReadOnlyTool,
  insertApprovalRecord,
  listApprovalRecords,
  mergeApprovalPartsIntoRuns,
  pendingApprovalRecordsForRun,
  updateApprovalStatus,
  type IApprovalRecord,
  type IApprovalSignalValue,
  type IApprovalStatus,
  type IApprovalToolPolicy,
} from "./approvals";
import {
  getResourceLinks,
  getThreadById,
  getThreadCollaborators,
  getThreadSummary,
  linkMentionedResources,
  updateThreadPlanMode,
  updateThreadAgentStatus,
  updateThreadSummary,
} from "../db/threads";
import {
  messageText,
  parseApprovalPolicy,
  summaryLine,
  type IThreadRow,
} from "../db/rows";
import type { Env } from "../env";
import { cosSystemPrompt, createCosToolRegistrations } from "../mcp/cos";
import { writeAudit, type IMcpActor } from "../mcp/service/core";
import { notifyWorkspace } from "../workspace/notify";
import { createDeepSeekModels, pickDeepSeekModel } from "./models";
import {
  DEFAULT_MODEL_ID,
  DEFAULT_THINKING_LEVEL,
  normalizeThinkingLevel,
  parseModelId,
  parseThinkingLevel,
  type IModelRunSettings,
} from "../model-settings";
import { contentFromParts } from "./content";
import { MAX_TURNS_PER_RUN } from "./limits";
import { runPiTurn } from "./pi-turn";
import {
  createSandboxToolRegistrations,
  sandboxSystemPrompt,
} from "../sandboxes/tools";
import { seedDraft } from "./seed";
import { readSandboxAttachment } from "../files/store";
import {
  notifyApprovalRequested,
  notifyMentions,
  notifyThreadReply,
} from "../push/store";
import {
  firstOccurrence,
  isValidTimezone,
  nextOccurrenceAfter,
} from "../schedules/recurrence";
import {
  jobsToSchedules,
  parseScheduledPayload,
  SCHEDULE_JOB_FN,
  scheduleFromJob,
} from "../schedules/jobs";
import { createScheduleToolRegistrations } from "../schedules/tools";
import { aiheroSkillSource } from "../skills/aihero";
import {
  loadThreadOpenComments,
  renderArtifactCommentsPrompt,
} from "../artifacts/comments";
import {
  COMMENT_AGENT_START_BODY,
  commentAgentFinalBody,
  commentAgentProgressBody,
  commentAgentPrompt,
  zCommentAgentRequest,
  type ICommentRunHooks,
} from "../artifacts/agent-comments";
import { publishArtifactFromSandbox } from "../artifacts/publish";
import {
  createArtifactComment,
  getArtifactCommentById,
  updateArtifactCommentBody,
} from "../artifacts/store";
import { createArtifactToolRegistrations } from "../artifacts/tools";
import { createUiToolRegistrations } from "./ui-tools";
import {
  createBoardToolRegistrations,
  type IBoardToolDeps,
} from "../boards/tools";
import { getBoardSnapshot, listBoards } from "../boards/store";
import { renderBoardContext } from "../boards/sense";
import {
  boardCommentAgentPrompt,
  zBoardCommentAgentRequest,
  type IBoardCommentAgentRequest,
} from "../boards/agent-comments";
import {
  addAgentBoardCommentReply,
  updateAgentBoardCommentReply,
} from "../boards/comments";
import {
  getEffectiveStyleGuideForThread,
  renderStyleGuidePrompt,
  setProjectStyleGuide,
  styleGuideAudit,
} from "../style-guides/service";
import {
  loadOwnProfile,
  renderPrivateProfilePrompt,
} from "../onboarding/profile-prompt";
import { createStyleGuideToolRegistration } from "../style-guides/tools";
import { createSiteToolRegistrations } from "../sites/tools";
import { listThreadSandboxRows } from "../sandboxes/store";
import { archiveSite, createSite } from "../sites/service";
import { findSiteForThread, listSites } from "../sites/store";
import { studioSkillSource } from "../skills/studio";
import { sitesSkillSource } from "../skills/sites";
import { createWidgetToolRegistration } from "../widgets/tools";
import { createPlanToolRegistrations } from "./plan-tools";
import { createThreadConnectToolRegistrations } from "../connect/tools";
import { renderGoogleConnectPrompt } from "../connect/prompt";
import { renderMicrosoftConnectPrompt } from "../connect/microsoft-prompt";
import {
  activatePlan,
  createProposedPlan,
  getThreadPlan,
  parseProposePlanInput,
  settlePlanApproval,
  updatePlanStep,
} from "./plan";
import { loadThreadSkills, renderThreadSkillsPrompt } from "./skills";
import {
  appendEvent,
  appendMessage,
  findMessageByMutation,
  getMeta,
  hasMeta,
  initThreadStore,
  lastEventSeq,
  listEvents,
  listMessagePage,
  listMessages,
  listRuns,
  saveRun,
  setMeta,
} from "./store";
import {
  buildSuggestionPrompt,
  parseSuggestionCache,
  parseSuggestionResponse,
  SUGGESTION_SYSTEM_PROMPT,
} from "./suggestions";

type ISendBody = {
  clientMutationId: string;
  parts: IThreadMessage["parts"];
};

type ISuggestionScope = {
  workspace_name: string;
  project_name: string | null;
};

type IApprovalResolutionResult =
  | { ok: true; approval: IApprovalPart; duplicate: boolean }
  | { ok: false; error: string; status: number };

const SYSTEM_ACTOR: IMcpActor = {
  id: "system",
  email: "system@shell.local",
  name: "System",
  picture: null,
};

const SNAPSHOT_MESSAGE_LIMIT = 50;

const duplicateMessageResponse = (
  message: IThreadMessage,
  clientMutationId: string,
) =>
  Response.json({
    clientMutationId,
    messageId: message.id,
    seq: message.seq,
  });

const zSystemMessageBody = z.object({
  text: z.string().trim().min(1).max(1000),
  event: z.string().min(1).max(80).optional(),
  clientMutationId: z.string().min(1).max(160).optional(),
});

const internalUser = (request: Request) => ({
  id: request.headers.get("x-shell-user-id") ?? "u-unknown",
  name: request.headers.get("x-shell-user-name") ?? "Teammate",
  picture: request.headers.get("x-shell-user-picture") || null,
});

type IRunOutcomeResult = {
  status: string;
  reason?: string;
  text?: string;
};

type IThreadSocketFrame = {
  type?: string;
  after?: number;
  runId?: string;
  approvalId?: string;
  decision?: "approved" | "denied";
  reason?: string;
  callId?: string;
  ok?: boolean;
  result?: unknown;
  error?: string;
};

const WEB_CITATIONS_PROMPT =
  "When you rely on web_search or web_fetch results, cite the source inline as a markdown link [title](url) so the UI can attach source previews. Never invent URLs.";

const PLAN_BUILD_PROMPT =
  "This thread is in Build mode. For non-trivial multi-step tasks or when the user asks for a plan, call propose_plan with concise steps; the principal must approve it before you start. While executing an approved plan, call update_plan_step to mark steps in_progress and completed. Do not call propose_plan for simple single-step replies.";

const PLAN_ACTIVE_PROMPT =
  "This thread is in Plan mode. Do not modify files, artifacts, workspace state, or call any mutating tool until you call propose_plan and the principal approves it. Use read-only tools to investigate, then call propose_plan with a short explanation and concrete steps. After approval, execute the plan and call update_plan_step as you start and finish steps.";

const staleRunOutcome = (result: IRunOutcomeResult) => {
  if (result.status === "done")
    return { status: "completed" as const, error: null };
  if (result.reason === "aborted")
    return { status: "aborted" as const, error: null };
  const interrupted =
    result.reason === "not_found" || result.reason === "interrupted";
  const reason = interrupted ? "Interrupted" : (result.reason ?? "error");
  return {
    status: "error" as const,
    error: `${reason}${result.text ? `: ${result.text}` : ""}`,
  };
};

type IModelThreadFields = {
  model_id?: string | null;
  thinking_level?: string | null;
};

type IModelWorkspaceFields = {
  default_model_id?: string | null;
  default_thinking_level?: string | null;
};

const pickModelId = (
  thread: IModelThreadFields | null,
  workspace: IModelWorkspaceFields | null,
  fallback: IModelRunSettings["modelId"],
) =>
  parseModelId(thread?.model_id) ??
  parseModelId(workspace?.default_model_id) ??
  fallback;

const pickThinkingLevel = (
  thread: IModelThreadFields | null,
  workspace: IModelWorkspaceFields | null,
  modelId: IModelRunSettings["modelId"],
) =>
  normalizeThinkingLevel(
    modelId,
    parseThinkingLevel(thread?.thinking_level) ??
      parseThinkingLevel(workspace?.default_thinking_level) ??
      DEFAULT_THINKING_LEVEL,
  );

const artifactEntryDownload = async (
  env: Env,
  thread: IThreadRow,
  args: { path?: string; entry?: string },
  actorId: string,
): Promise<IFilePart | undefined> => {
  try {
    const entry = (args.entry?.trim() || "index.html").replace(/^\/+/, "");
    const dir = args.path?.trim() || "site";
    return await readSandboxAttachment(
      env,
      thread,
      undefined,
      `${dir}/${entry}`,
      entry.split("/").pop() || "index.html",
      actorId,
    );
  } catch {
    return undefined;
  }
};

export class ThreadAgent extends DurableObject<Env> {
  private readonly models = createDeepSeekModels(this.env.DEEPSEEK_API_KEY);
  private readonly registry = createRegistry();
  private threadId = this.ctx.id.name?.replace(/^thread:/, "") ?? "";
  private toolsInstalled = false;
  private activeActor = { id: "u-unknown", name: "Teammate" };
  private activePrincipal = false;
  private activeWorkspaceId = "";
  private activeThreadReadOnly = false;
  private activitySync: Promise<void> = Promise.resolve();
  private boardToolDeps: IBoardToolDeps | null = null;
  private uiPending = new Map<
    string,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
      socket: WebSocket;
    }
  >();

  readonly harness = new PiHarness({
    agentName: "ShellThread",
    harness: async ({ storage, context, onWake }) => {
      await this.installTools();
      return Harness.open(
        storage,
        {
          models: this.models,
          registry: this.registry,
          onWake,
          settings: {
            retry: { enabled: true, maxRetries: 2, baseDelayMs: 800 },
            progress: { persistWithinMs: 120 },
          },
        },
        context,
      );
    },
    defaults: {
      model: {
        provider: "deepseek",
        id: this.envModelId(),
      },
      thinkingLevel: DEFAULT_THINKING_LEVEL,
      maxTurns: MAX_TURNS_PER_RUN,
    },
  });

  private envModelId() {
    return parseModelId(this.env.DEEPSEEK_MODEL) ?? DEFAULT_MODEL_ID;
  }

  private async workspaceModelRow(workspaceId: string | undefined) {
    if (!workspaceId) return null;
    return this.env.DB.prepare(
      "SELECT default_model_id, default_thinking_level FROM workspaces WHERE id = ?",
    )
      .bind(workspaceId)
      .first<{
        default_model_id: string | null;
        default_thinking_level: string | null;
      }>();
  }

  private async resolveModelSettings(): Promise<IModelRunSettings> {
    const thread = await getThreadById(this.env.DB, this.threadId);
    const workspace = await this.workspaceModelRow(thread?.workspace_id);
    const modelId = pickModelId(thread, workspace, this.envModelId());
    return {
      modelId,
      thinkingLevel: pickThinkingLevel(thread, workspace, modelId),
      contextWindow:
        this.models.getModel("deepseek", modelId)?.contextWindow ?? 0,
    };
  }

  private readonly lifecycle = Lifecycle.install(this).use(this.harness);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    initThreadStore(ctx.storage.sql);
  }

  private clockSection() {
    return {
      key: "clock",
      render: () =>
        `Current UTC time: ${new Date().toISOString()}. Use this for relative reminders and dates; ask the user for their timezone when unclear.`,
      tag: false,
    };
  }

  private boardSection() {
    return {
      key: "thread-boards",
      render: () => this.renderBoardsPrompt(),
      tag: false,
    };
  }

  private googleConnectSection() {
    return {
      key: "google-connect",
      render: async () =>
        this.activePrincipal
          ? renderGoogleConnectPrompt(this.env, this.threadId)
          : undefined,
      tag: false,
    };
  }

  private microsoftConnectSection() {
    return {
      key: "microsoft-connect",
      render: async () =>
        this.activePrincipal
          ? renderMicrosoftConnectPrompt(this.env, this.threadId)
          : undefined,
      tag: false,
    };
  }

  private teamSection() {
    return {
      key: "workspace-team",
      render: async () => this.renderTeamPrompt(),
      tag: false,
    };
  }

  private shellSections() {
    return [
      { key: "preamble", render: () => sandboxSystemPrompt(), tag: false },
      {
        key: "web-citations",
        render: () => WEB_CITATIONS_PROMPT,
        tag: false,
      },
      {
        key: "plan-mode",
        render: () => this.renderPlanModePrompt(),
        tag: false,
      },
      this.clockSection(),
      {
        key: "thread-skills",
        render: async () =>
          renderThreadSkillsPrompt(
            await loadThreadSkills(this.env, this.threadId),
          ),
        tag: false,
      },
      {
        key: "thread-artifacts",
        render: async () =>
          renderArtifactCommentsPrompt(
            await loadThreadOpenComments(this.env, this.threadId),
          ),
        tag: false,
      },
      this.boardSection(),
      {
        key: "style-guide",
        render: async () =>
          renderStyleGuidePrompt(
            await getEffectiveStyleGuideForThread(this.env, this.threadId),
          ),
        tag: false,
      },
      this.teamSection(),
      this.googleConnectSection(),
      this.microsoftConnectSection(),
    ];
  }

  private async renderPlanModePrompt() {
    const thread = await getThreadById(this.env.DB, this.threadId);
    return thread?.plan_mode ? PLAN_ACTIVE_PROMPT : PLAN_BUILD_PROMPT;
  }

  private async renderTeamPrompt() {
    if (!this.activePrincipal) return undefined;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) return undefined;
    const rows = await this.env.DB.prepare(
      `SELECT u.id, u.name, u.picture, m.role
       FROM account_members m
       JOIN users u ON u.id = m.user_id
       JOIN workspaces w ON w.account_id = m.account_id
       WHERE w.id = ?
       ORDER BY m.role ASC, u.name ASC`,
    )
      .bind(thread.workspace_id)
      .all<{
        id: string;
        name: string;
        picture: string | null;
        role: string;
      }>();
    if (rows.results.length === 0) return undefined;
    const lines = rows.results.map(
      row =>
        `- ${row.name} (${row.role === "principal" ? "Principal" : "Member"}, userId ${row.id})`,
    );
    return `## Workspace team\nYou can answer questions about the workspace team and render a visual team card with show_widget (kind=team). Do not invent online presence; use status offline unless the user tells you otherwise.\n${lines.join("\n")}`;
  }

  private previousBoardContext() {
    const rows = this.sql
      .exec<{ board_id: string; snapshot_json: string }>(
        "SELECT board_id, snapshot_json FROM board_context_snapshots",
      )
      .toArray();
    return new Map(rows.map(row => [row.board_id, row.snapshot_json]));
  }

  private saveBoardContext(
    entries: ReadonlyArray<{
      id: string;
      snapshot: IBoardSnapshot;
      rev?: number;
    }>,
  ) {
    for (const entry of entries) {
      this.sql.exec(
        `INSERT INTO board_context_snapshots
          (board_id, snapshot_json, rev, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(board_id) DO UPDATE SET
           snapshot_json = excluded.snapshot_json,
           rev = excluded.rev,
           updated_at = excluded.updated_at`,
        entry.id,
        JSON.stringify(entry.snapshot),
        entry.rev ?? 0,
        Date.now(),
      );
    }
  }

  private async renderBoardsPrompt() {
    if (!this.activeWorkspaceId) return undefined;
    const linked = await listBoards(
      this.env,
      this.activeActor.id,
      this.activeWorkspaceId,
      this.threadId,
    );
    const previousByBoard = this.previousBoardContext();
    const entries: Array<{
      id: string;
      title: string;
      snapshot: IBoardSnapshot;
      previous?: IBoardSnapshot | null;
      rev?: number;
    }> = [];
    for (const board of linked.slice(0, 5)) {
      const data = await getBoardSnapshot(this.env, board.id);
      if (!data.snapshot) continue;
      const previousJson = previousByBoard.get(board.id);
      entries.push({
        id: board.id,
        title: board.title,
        snapshot: data.snapshot,
        previous: previousJson
          ? (JSON.parse(previousJson) as IBoardSnapshot)
          : null,
        rev: data.rev,
      });
    }
    const rendered = renderBoardContext(entries);
    if (!rendered) return undefined;
    this.saveBoardContext(entries);
    return rendered;
  }

  private async announceBoardCreated(board: { id: string; title: string }) {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) return;
    const created = appendMessage(this.sql, {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "agent",
      authorId: AGENT_AUTHOR_USER_ID,
      authorName: AGENT_AUTHOR_NAME,
      parts: [
        {
          type: "jam_board_embed",
          resourceId: board.id,
          title: board.title,
        },
      ],
      runId: null,
      createdAt: Date.now(),
    });
    this.broadcast(created.event);
    await this.notifySummary(thread, created.message);
  }

  private syncBoardToolDeps() {
    this.boardToolDeps ??= {
      env: this.env,
      threadId: this.threadId,
      actor: {
        id: "u-unknown",
        email: "",
        name: "Teammate",
        picture: null,
      },
      workspaceId: "",
      principal: false,
      threadReadOnly: false,
      announce: board => this.announceBoardCreated(board),
    };
    const deps = this.boardToolDeps;
    deps.actor.id = this.activeActor.id;
    deps.actor.name = this.activeActor.name;
    deps.workspaceId = this.activeWorkspaceId;
    deps.principal = this.activePrincipal;
    deps.threadReadOnly = this.activeThreadReadOnly;
    return deps;
  }

  private collaborationTools() {
    return [
      ...createSandboxToolRegistrations(this.env, this.threadId),
      ...createBoardToolRegistrations(this.syncBoardToolDeps()),
      ...createUiToolRegistrations({
        call: (tool, input) => this.callUiTool(tool, input),
      }),
      ...createArtifactToolRegistrations({
        publish: args => this.publishArtifactTool(args),
        resolveComment: id => this.resolveArtifactCommentTool(id),
      }),
      ...createScheduleToolRegistrations({
        create: input => this.createSchedule(input),
        list: () => this.listSchedules(),
        cancel: id => this.cancelSchedule(id),
      }),
      createStyleGuideToolRegistration({
        set: input => this.setStyleGuideTool(input),
      }),
      createWidgetToolRegistration(),
      ...createSiteToolRegistrations({
        expose: input => this.exposeSiteTool(input),
        list: () => this.listSitesTool(),
        remove: id => this.removeSiteTool(id),
      }),
      ...createPlanToolRegistrations({
        propose: args => this.proposePlanTool(args),
        updateStep: args => this.updatePlanStepTool(args),
      }),
    ];
  }

  private retrievalTools(includeConnect = true) {
    return [
      this.attachFileTool(),
      ...(includeConnect
        ? createThreadConnectToolRegistrations({
            env: this.env,
            threadId: this.threadId,
            actorId: () => this.activeActor.id,
            isPrincipal: () => this.activePrincipal,
          })
        : []),
      webSearchTool({
        source: createShellWebSearchSource(this.env.AI),
        limit: 5,
        timeoutMs: 25_000,
      }),
      webFetchTool({ binding: this.env.AI }),
    ];
  }

  private shellTools(includeConnect = true) {
    return [
      ...this.collaborationTools(),
      ...this.retrievalTools(includeConnect),
    ];
  }

  private installApprovalHook() {
    this.registry.install(
      defineExtension({
        name: "shell-approvals",
        hooks: [
          hook(ToolTask, {
            beforeTool: (call, api, context) =>
              this.approvalBeforeTool(call, api, context),
          }),
        ],
      }),
    );
  }

  private approvalGateOutcome(
    approvalId: string,
    state: SignalState<IApprovalSignalValue> | undefined,
  ) {
    if (!state) return null;
    if (state.kind === "expired") {
      this.settleApproval(approvalId, "expired", null, "Approval expired");
      return { block: "Approval expired" };
    }
    const { allow, by, reason } = state.value;
    this.settleApproval(
      approvalId,
      allow ? "approved" : "denied",
      by,
      reason ?? null,
    );
    if (allow) return undefined;
    return {
      block: reason
        ? `Approval denied by ${by}: ${reason}`
        : `Approval denied by ${by}`,
    };
  }

  private async approvalPolicyForTool(toolName: string) {
    const direct = approvalPolicyFor(toolName);
    if (direct) return direct;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) return null;
    const row = await this.env.DB.prepare(
      "SELECT approval_policy FROM workspaces WHERE id = ?",
    )
      .bind(thread.workspace_id)
      .first<{ approval_policy: string | null }>();
    return approvalPolicyFor(
      toolName,
      parseApprovalPolicy(row?.approval_policy),
    );
  }

  private async planModeBlock(toolName: string) {
    if (toolName === "propose_plan" || isReadOnlyTool(toolName)) return null;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread?.plan_mode) return null;
    const plan = await getThreadPlan(this.env, this.threadId);
    if (plan?.status === "active") return null;
    return `Plan mode is enabled. Call propose_plan and wait for principal approval before using ${toolName}.`;
  }

  private async approvalBeforeTool(
    call: ToolHookCall,
    api: HookApi,
    context: Context,
  ) {
    if (
      call.name === "propose_plan" &&
      !parseProposePlanInput(call.arguments)
    ) {
      return { block: "Plan proposal must include 1-20 steps with titles" };
    }
    const planBlock = await this.planModeBlock(call.name);
    if (planBlock) return { block: planBlock };
    const policy = await this.approvalPolicyForTool(call.name);
    if (!policy) return undefined;
    const signalKey = await approvalArgsKey(call.name, call.arguments);
    const state = await api.readSignal(ApprovalSignal, signalKey, context);
    const approvalId = await approvalIdFor(String(api.taskId), signalKey);
    const outcome = this.approvalGateOutcome(approvalId, state);
    if (outcome !== null) return outcome;
    const until = await api.memo(
      `approval.until.${signalKey}`,
      api.now() + APPROVAL_TTL_MS,
      context,
    );
    this.ensureApproval({
      approvalId,
      taskId: String(api.taskId),
      signalKey,
      toolName: call.name,
      args: call.arguments,
      policy,
      expiresAt: until,
    });
    if (call.name === "propose_plan") {
      await this.preparePlanApproval(call.arguments, approvalId);
    }
    return { sleep: { signals: [ApprovalSignal.key(signalKey)], until } };
  }

  private async installTools() {
    if (this.toolsInstalled) return;
    this.toolsInstalled = true;
    this.installApprovalHook();
    const thread = await getThreadById(this.env.DB, this.threadId);
    this.registry.install({
      name: "shell-sandbox",
      sections: this.shellSections(),
      tools: this.shellTools(thread?.kind !== "cos"),
    });
    this.registry.install(
      await piSkills([
        aiheroSkillSource(),
        sitesSkillSource(),
        studioSkillSource(),
      ]),
    );
    await this.installCosTools();
  }

  private async installCosTools() {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread || thread.kind !== "cos") return;
    const principal = await this.env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.picture
       FROM threads t
       JOIN workspaces w ON w.id = t.workspace_id
       JOIN accounts a ON a.id = w.account_id
       JOIN users u ON u.id = a.principal_user_id
       WHERE t.id = ?`,
    )
      .bind(this.threadId)
      .first<IMcpActor>();
    if (!principal) return;
    this.registry.install({
      name: "shell-cos",
      sections: [
        {
          key: "workspace",
          render: () => cosSystemPrompt(thread.workspace_id),
          tag: false,
        },
        {
          key: "principal-profile",
          render: async () =>
            renderPrivateProfilePrompt(
              await loadOwnProfile(this.env, thread.workspace_id, principal.id),
              principal.name,
            ),
          tag: false,
        },
      ],
      tools: createCosToolRegistrations(
        this.env,
        principal,
        thread.workspace_id,
      ),
    });
  }

  private async deliverSandboxFile(args: Record<string, unknown>) {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    const path = typeof args.path === "string" ? args.path : "";
    if (!path) throw new Error("path is required");
    const file = await readSandboxAttachment(
      this.env,
      thread,
      typeof args.sandbox === "string" ? args.sandbox : undefined,
      path,
      typeof args.name === "string" ? args.name : undefined,
      this.activeActor.id,
    );
    const message: Omit<IThreadMessage, "seq"> = {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "agent",
      authorId: AGENT_AUTHOR_USER_ID,
      authorName: AGENT_AUTHOR_NAME,
      parts: [file],
      runId: null,
      createdAt: Date.now(),
    };
    const created = appendMessage(this.sql, message);
    this.broadcast(created.event);
    await this.notifySummary(thread, created.message);
    return file;
  }

  private attachFileTool() {
    return {
      name: "attach_file",
      description:
        "Deliver a file from the linked sandbox into this thread as a downloadable attachment (zip, html, image, pdf, etc). path is relative to /workspace or absolute under /workspace; optional name overrides the download filename; optional sandbox selects a linked sandbox by id or name.",
      parameters: z.toJSONSchema(
        z.object({
          path: z.string().min(1),
          name: z.string().min(1).optional(),
          sandbox: z.string().min(1).optional(),
        }),
        { io: "input" },
      ) as object,
      replay: "unsafe" as const,
      execute: async (args: Record<string, unknown>) => {
        try {
          const file = await this.deliverSandboxFile(args);
          return {
            output: [
              {
                type: "text" as const,
                text: `Delivered "${file.name}" (${file.size} bytes) to the thread as a downloadable attachment.`,
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: `Could not attach file: ${error instanceof Error ? error.message : "unknown error"}`,
              },
            ],
          };
        }
      },
    };
  }

  listSchedules(): ISchedule[] {
    try {
      return jobsToSchedules(this.lifecycle.jobs.list());
    } catch {
      return [];
    }
  }

  private async createSchedule(
    input: IScheduleInput,
    createdBy = this.activeActor.id,
  ): Promise<ISchedule> {
    if (!isValidTimezone(input.timezone)) {
      throw new Error(`Unknown timezone "${input.timezone}"`);
    }
    const now = Date.now();
    const nextRunAt = firstOccurrence(input.recurrence, input.timezone, now);
    if (nextRunAt === null) {
      throw new Error(
        input.recurrence.type === "once"
          ? "Schedule time must be in the future"
          : "Could not compute the next run time",
      );
    }
    const payload: IScheduledJobPayload = {
      kind: "shell.schedule",
      title: input.title?.trim() || "Scheduled reminder",
      prompt: input.prompt.trim(),
      timezone: input.timezone,
      recurrence: input.recurrence,
      createdBy,
    };
    const job = await this.lifecycle.jobs.push({
      id: `sch-${crypto.randomUUID()}`,
      fn: SCHEDULE_JOB_FN,
      time: nextRunAt,
      payload,
      retry: { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 10_000 },
    });
    return scheduleFromJob(job)!;
  }

  private async cancelSchedule(
    id: string,
    actor = { userId: this.activeActor.id, principal: this.activePrincipal },
  ): Promise<"cancelled" | "not_found" | "forbidden"> {
    const job = this.lifecycle.jobs.get(id);
    if (!job || job.fn !== SCHEDULE_JOB_FN) return "not_found";
    const payload = parseScheduledPayload(job.payload);
    if (!payload) return "not_found";
    if (!actor.principal && payload.createdBy !== actor.userId) {
      return "forbidden";
    }
    return (await this.lifecycle.jobs.cancel(id)) ? "cancelled" : "not_found";
  }

  async onJob(context: LifecycleJobContext) {
    const job = context.job;
    if (job.fn !== SCHEDULE_JOB_FN) return;
    const payload = parseScheduledPayload(job.payload);
    if (!payload) return;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread || thread.read_only) return;
    await this.deliverScheduledPrompt(thread, job, payload);
    if (payload.recurrence.type === "once") return;
    const nextRunAt = nextOccurrenceAfter(
      payload.recurrence,
      payload.timezone,
      Date.now(),
    );
    return nextRunAt ? { rescheduleAt: nextRunAt } : undefined;
  }

  private async deliverScheduledPrompt(
    thread: IThreadRow,
    job: LifecycleJob,
    payload: IScheduledJobPayload,
  ) {
    await this.ensureSeeded(thread);
    await this.reconcileRuns();
    const occurrenceKey = `${job.id}:${job.time}`;
    const message = await this.appendScheduledMessage(
      thread,
      payload,
      occurrenceKey,
    );
    const promptText = `A scheduled instruction from the user is due now. Carry it out in this thread and reply to the user normally; do not narrate that this is a system or scheduled prompt.\nTitle: ${payload.title}\nInstruction: ${payload.prompt}`;
    const entry = {
      kind: "shell.schedule",
      data: {
        scheduleId: job.id,
        title: payload.title,
        scheduledFor: job.time,
      },
    };
    if (await this.harness.session().busy()) {
      await this.harness.submit(promptText, {
        operationId: occurrenceKey,
        whenBusy: "steer",
        entry,
        onAbort: "keep",
      });
      return;
    }
    this.activeActor = { id: payload.createdBy, name: payload.title };
    this.activePrincipal = false;
    this.startRun(thread, occurrenceKey, message, promptText, {
      runId: `run-${job.id}-${job.time}`,
      submitOptions: { entry, onAbort: "keep" },
    });
  }

  private async appendScheduledMessage(
    thread: IThreadRow,
    payload: IScheduledJobPayload,
    occurrenceKey: string,
  ) {
    const existing = findMessageByMutation(this.sql, occurrenceKey);
    if (existing) return existing;
    const draft: Omit<IThreadMessage, "seq"> = {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "system",
      authorId: null,
      authorName: payload.title,
      parts: [{ type: "text", text: payload.prompt }],
      runId: null,
      clientMutationId: occurrenceKey,
      createdAt: Date.now(),
    };
    const created = appendMessage(this.sql, draft);
    this.broadcast(created.event);
    await this.notifySummary(thread, created.message);
    return created.message;
  }

  private async handleScheduleRequest(request: Request, url: URL) {
    if (url.pathname === "/schedules" && request.method === "GET") {
      return Response.json({ schedules: this.listSchedules() });
    }
    if (url.pathname === "/schedules" && request.method === "POST") {
      return this.createScheduleRoute(request);
    }
    if (url.pathname.startsWith("/schedules/") && request.method === "DELETE") {
      return this.cancelScheduleRoute(request, url.pathname);
    }
    return null;
  }

  private async createScheduleRoute(request: Request) {
    const parsed = zScheduleInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json({ error: "Invalid schedule" }, { status: 400 });
    }
    const user = internalUser(request);
    this.activeActor = { id: user.id, name: user.name };
    try {
      const schedule = await this.createSchedule(parsed.data, user.id);
      return Response.json(schedule, { status: 201 });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Invalid schedule" },
        { status: 400 },
      );
    }
  }

  private async cancelScheduleRoute(request: Request, pathname: string) {
    const id = decodeURIComponent(pathname.slice("/schedules/".length));
    if (!id) return Response.json({ error: "Not found" }, { status: 404 });
    const user = internalUser(request);
    const principal = request.headers.get("x-shell-principal") === "true";
    const result = await this.cancelSchedule(id, {
      userId: user.id,
      principal,
    });
    if (result === "forbidden") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    if (result === "not_found") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    return Response.json({ ok: true });
  }

  private async publishArtifactTool(args: {
    artifactId?: string;
    title?: string;
    path?: string;
    entry?: string;
    kind?: IArtifactType;
  }) {
    const studioUserId = this.activeActor.id;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    const result = await publishArtifactFromSandbox(this.env, {
      threadId: this.threadId,
      workspaceId: thread.workspace_id,
      createdBy: studioUserId,
      ...args,
    });
    const download = await artifactEntryDownload(
      this.env,
      thread,
      args,
      studioUserId,
    );
    const message: Omit<IThreadMessage, "seq"> = {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "agent",
      authorId: AGENT_AUTHOR_USER_ID,
      authorName: AGENT_AUTHOR_NAME,
      parts: [
        {
          type: "artifact",
          id: result.artifactId,
          studioUserId,
          kind: result.kind,
          title: result.title,
          url: result.previewUrl,
          ...(download ? { file: download } : {}),
        },
      ],
      runId: null,
      createdAt: Date.now(),
    };
    const created = appendMessage(this.sql, message);
    this.broadcast(created.event);
    await this.notifySummary(thread, created.message);
    return result;
  }

  private async resolveArtifactCommentTool(commentId: string) {
    const row = await this.env.DB.prepare(
      `SELECT c.id FROM artifact_comments c
       JOIN artifacts a ON a.id = c.artifact_id
       WHERE c.id = ? AND a.thread_id = ?`,
    )
      .bind(commentId, this.threadId)
      .first<{ id: string }>();
    if (!row) return false;
    await this.env.DB.prepare(
      "UPDATE artifact_comments SET status = 'resolved', updated_at = ? WHERE id = ?",
    )
      .bind(Date.now(), commentId)
      .run();
    const comment = await getArtifactCommentById(this.env, commentId);
    if (comment && comment.threadId === this.threadId) {
      const event = appendEvent(this.sql, "artifact.comment.updated", {
        comment,
      });
      this.broadcast(event);
    }
    return true;
  }

  private async exposeSiteTool(input: {
    port: number;
    slug?: string;
    title?: string;
    sandbox?: string;
  }) {
    if (!this.activePrincipal) {
      throw new Error("Only the workspace principal can expose public sites");
    }
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    const linked = await listThreadSandboxRows(this.env.DB, this.threadId);
    if (linked.length === 0) {
      throw new Error("Link a workspace to this thread before exposing a site");
    }
    const requested = input.sandbox?.trim();
    const sandbox = requested
      ? linked.find(row => row.id === requested || row.name === requested)
      : (linked.find(row => row.isDefault) ?? linked[0]);
    if (!sandbox) {
      throw new Error(`Sandbox "${requested}" is not linked to this thread`);
    }
    return createSite(this.env, {
      workspaceId: thread.workspace_id,
      projectId: thread.project_id,
      threadId: this.threadId,
      sandboxId: sandbox.id,
      body: { port: input.port, slug: input.slug, title: input.title },
      actor: {
        id: this.activeActor.id,
        name: this.activeActor.name,
      },
    });
  }

  private async listSitesTool() {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    const result = await listSites(this.env, {
      workspaceId: thread.workspace_id,
      userId: this.activeActor.id,
      principal: this.activePrincipal,
      threadId: this.threadId,
    });
    return result.sites;
  }

  private async removeSiteTool(identifier: string) {
    if (!this.activePrincipal) {
      throw new Error("Only the workspace principal can remove public sites");
    }
    const row = await findSiteForThread(
      this.env,
      this.threadId,
      identifier.trim(),
    );
    if (!row)
      throw new Error(`Site "${identifier}" was not found in this thread`);
    await archiveSite(this.env, {
      site: row,
      actor: { id: this.activeActor.id, name: this.activeActor.name },
    });
    return { slug: row.slug, title: row.title };
  }

  private async setStyleGuideTool(input: {
    name?: string;
    content: string;
    projectId?: string;
  }) {
    if (!this.activePrincipal) {
      throw new Error(
        "Only the workspace principal can update the style guide",
      );
    }
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    let projectId = thread.project_id;
    if (input.projectId) {
      const project = await this.env.DB.prepare(
        "SELECT id FROM projects WHERE id = ? AND workspace_id = ?",
      )
        .bind(input.projectId, thread.workspace_id)
        .first<{ id: string }>();
      if (!project) throw new Error("Project not found in this workspace");
      projectId = project.id;
    }
    if (!projectId) {
      throw new Error(
        "This thread is not in a project; move it to a project first or pass projectId",
      );
    }
    const guide = await setProjectStyleGuide(this.env, {
      workspaceId: thread.workspace_id,
      projectId,
      content: input.content,
      name: input.name,
      updatedBy: this.activeActor.id,
    });
    await styleGuideAudit(
      this.env,
      { id: this.activeActor.id, name: this.activeActor.name },
      {
        workspaceId: thread.workspace_id,
        projectId,
        kind: "project.style_guide_updated",
        name: guide.name,
      },
    );
    return { name: guide.name, updatedAt: guide.updatedAt };
  }

  private ensureApproval(input: {
    approvalId: string;
    taskId: string;
    signalKey: string;
    toolName: string;
    args: unknown;
    policy: IApprovalToolPolicy;
    expiresAt: number;
  }) {
    const existing = getApprovalRecord(this.sql, input.approvalId);
    if (existing) return existing;
    const active = listRuns(this.sql)
      .filter(run => run.status === "running" || run.status === "queued")
      .at(-1);
    const runId = active?.id ?? "run-system";
    const record: IApprovalRecord = {
      approvalId: input.approvalId,
      runId,
      taskId: input.taskId,
      signalKey: input.signalKey,
      toolName: input.toolName,
      risk: input.policy.risk,
      title: input.policy.title,
      description: input.policy.description,
      argsPreview: approvalArgsPreview(input.args),
      status: "pending",
      createdAt: Date.now(),
      expiresAt: input.expiresAt,
      decidedBy: null,
      decidedAt: null,
      reason: null,
    };
    insertApprovalRecord(this.sql, record);
    if (input.toolName !== "propose_plan") {
      this.broadcast(
        appendEvent(this.sql, "run.approval_requested", {
          runId,
          part: approvalPartOf(record),
        }),
      );
    }
    this.ctx.waitUntil(this.pushApprovalRequest(record));
    this.ctx.waitUntil(this.syncAgentStatus());
    return record;
  }

  private syncAgentStatus() {
    const publish = this.publishAgentStatus.bind(this);
    this.activitySync = this.activitySync.then(publish, publish);
    return this.activitySync;
  }

  private async publishAgentStatus() {
    const status = listApprovalRecords(this.sql).some(
      record => record.status === "pending",
    )
      ? "approval"
      : listRuns(this.sql).some(
            run => run.status === "running" || run.status === "queued",
          )
        ? "working"
        : null;
    const summary = await updateThreadAgentStatus(
      this.env.DB,
      this.threadId,
      status,
    );
    if (!summary) return;
    await notifyWorkspace(this.env, summary.workspaceId, {
      type: "thread.updated",
      thread: summary,
    });
  }

  private async pushApprovalRequest(record: IApprovalRecord) {
    try {
      const thread = await getThreadById(this.env.DB, this.threadId);
      if (!thread) return;
      await notifyApprovalRequested(this.env, {
        workspaceId: thread.workspace_id,
        threadId: thread.id,
        threadTitle: thread.title,
        approvalId: record.approvalId,
        title: record.title,
        description: record.description,
        toolName: record.toolName,
      });
    } catch (error) {
      console.error("approval push failed", error);
    }
  }

  private async auditApproval(
    record: IApprovalRecord,
    kind: string,
    actor: IMcpActor,
  ) {
    try {
      const thread = await getThreadById(this.env.DB, this.threadId);
      if (!thread) return;
      const workspace = await this.env.DB.prepare(
        "SELECT account_id FROM workspaces WHERE id = ?",
      )
        .bind(thread.workspace_id)
        .first<{ account_id: string }>();
      await writeAudit(this.env, actor, {
        workspaceId: thread.workspace_id,
        accountId: workspace?.account_id ?? null,
        threadId: thread.id,
        kind,
        data: {
          approvalId: record.approvalId,
          toolName: record.toolName,
          title: record.title,
          reason: record.reason,
          runId: record.runId,
        },
      });
    } catch (error) {
      console.error("approval audit failed", error);
    }
  }

  private settleApproval(
    approvalId: string,
    status: IApprovalStatus,
    decidedBy: string | null,
    reason: string | null,
  ) {
    const existing = getApprovalRecord(this.sql, approvalId);
    if (!existing) return null;
    if (existing.status !== "pending") return existing;
    const updated = updateApprovalStatus(this.sql, {
      approvalId,
      status,
      decidedBy,
      reason,
    });
    if (!updated) return null;
    this.publishApprovalResolution(updated);
    this.ctx.waitUntil(this.syncAgentStatus());
    if (updated.status === "expired" || updated.status === "cancelled") {
      this.ctx.waitUntil(
        this.auditApproval(
          updated,
          updated.status === "expired"
            ? "approval.expired"
            : "approval.cancelled",
          SYSTEM_ACTOR,
        ),
      );
    }
    return updated;
  }

  private publishApprovalResolution(updated: IApprovalRecord) {
    if (updated.toolName === "propose_plan") {
      if (updated.status !== "pending") {
        this.ctx.waitUntil(
          this.settlePlanApprovalState(updated.approvalId, updated.status),
        );
      }
      return;
    }
    this.broadcast(
      appendEvent(this.sql, "run.approval_resolved", {
        runId: updated.runId,
        part: approvalPartOf(updated),
      }),
    );
  }

  private cancelPendingApprovals(runId: string, reason: string) {
    for (const record of pendingApprovalRecordsForRun(this.sql, runId)) {
      this.settleApproval(record.approvalId, "cancelled", null, reason);
    }
  }

  private emitPlan(plan: IThreadPlan) {
    this.broadcast(appendEvent(this.sql, "plan.updated", { plan }));
  }

  private async auditPlan(kind: string, data: Record<string, unknown>) {
    try {
      const thread = await getThreadById(this.env.DB, this.threadId);
      if (!thread) return;
      const workspace = await this.env.DB.prepare(
        "SELECT account_id FROM workspaces WHERE id = ?",
      )
        .bind(thread.workspace_id)
        .first<{ account_id: string }>();
      const actor = (await this.env.DB.prepare(
        "SELECT id, email, name, picture FROM users WHERE id = ?",
      )
        .bind(this.activeActor.id)
        .first<IMcpActor>()) ?? {
        id: this.activeActor.id,
        email: "",
        name: this.activeActor.name,
        picture: null,
      };
      await writeAudit(this.env, actor, {
        workspaceId: thread.workspace_id,
        accountId: workspace?.account_id ?? null,
        threadId: thread.id,
        kind,
        data,
      });
    } catch (error) {
      console.error("plan audit failed", error);
    }
  }

  private async preparePlanApproval(args: unknown, approvalId: string) {
    const input = parseProposePlanInput(args);
    if (!input) return;
    const existing = await getThreadPlan(this.env, this.threadId);
    if (existing?.approvalId === approvalId && existing.status === "proposed") {
      return;
    }
    const plan = await createProposedPlan(this.env, {
      threadId: this.threadId,
      approvalId,
      plan: input,
      createdBy: this.activeActor.id,
    });
    this.emitPlan(plan);
    await this.auditPlan("thread.plan_proposed", {
      planId: plan.id,
      approvalId,
      steps: plan.steps.length,
    });
  }

  private async settlePlanApprovalState(
    approvalId: string,
    status: "approved" | "denied" | "expired" | "cancelled",
  ) {
    const result = await settlePlanApproval(this.env, approvalId, status);
    if (!result) return;
    if (result.changed) this.emitPlan(result.plan);
    if (status === "approved") {
      const summary = await updateThreadPlanMode(
        this.env.DB,
        this.threadId,
        false,
      );
      if (summary) {
        await notifyWorkspace(this.env, summary.workspaceId, {
          type: "thread.updated",
          thread: summary,
        });
        this.broadcast(
          appendEvent(this.sql, "thread.updated", { thread: summary }),
        );
      }
    }
    await this.auditPlan(
      status === "approved" ? "thread.plan_approved" : "thread.plan_rejected",
      { planId: result.plan.id, approvalId, status },
    );
  }

  private async proposePlanTool(args: unknown): Promise<IThreadPlan> {
    const input = parseProposePlanInput(args);
    if (!input) throw new Error("Plan must include 1-20 steps with titles");
    const existing = await getThreadPlan(this.env, this.threadId);
    const reuse =
      existing?.status === "active" || existing?.status === "proposed";
    const { plan, changed } = await activatePlan(this.env, {
      threadId: this.threadId,
      plan: reuse ? null : input,
      createdBy: this.activeActor.id,
    });
    if (changed) this.emitPlan(plan);
    return plan;
  }

  private async updatePlanStepTool(
    args: unknown,
  ): Promise<{ plan: IThreadPlan; step: IPlanStep }> {
    const parsed = zUpdatePlanStepInput.safeParse(args);
    if (!parsed.success) throw new Error("Invalid plan step update");
    const result = await updatePlanStep(this.env, {
      threadId: this.threadId,
      ...parsed.data,
    });
    this.emitPlan(result.plan);
    await this.auditPlan("thread.plan_step_updated", {
      planId: result.plan.id,
      stepId: result.step.id,
      status: result.step.status,
      planStatus: result.plan.status,
    });
    return result;
  }

  private get sql() {
    return this.ctx.storage.sql;
  }

  private broadcast(event: IThreadEvent) {
    const message = JSON.stringify(event);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        // Disconnected sockets are cleaned up by the runtime.
      }
    }
  }

  private canSeed(thread: IThreadRow) {
    return (
      thread.last_message_at !== null &&
      Boolean(thread.last_summary) &&
      listMessages(this.sql).length === 0
    );
  }

  private seedFromThread(thread: IThreadRow) {
    if (!this.canSeed(thread)) return;
    appendMessage(this.sql, seedDraft(thread, Boolean(thread.read_only)));
  }

  private async ensureSeeded(thread: IThreadRow) {
    if (hasMeta(this.sql, "seeded")) return;
    this.seedFromThread(thread);
    setMeta(this.sql, "seeded", "1");
  }

  private finishStaleRun(
    run: IThreadSnapshot["runs"][number],
    status: IThreadSnapshot["runs"][number]["status"],
    error: string | null,
  ) {
    this.cancelPendingApprovals(run.id, "Run ended");
    const finishedAt = Date.now();
    const updated = {
      ...run,
      status,
      finishedAt,
      error,
      parts:
        status === "completed"
          ? [
              {
                type: "thought" as const,
                text: "Completed response.",
                status: "done" as const,
              },
            ]
          : [],
    };
    saveRun(this.sql, updated);
    if (status === "completed") {
      this.broadcast(
        appendEvent(this.sql, "run.completed", {
          runId: run.id,
          finishedAt,
        }),
      );
    } else if (status === "aborted") {
      this.broadcast(
        appendEvent(this.sql, "run.aborted", { runId: run.id, finishedAt }),
      );
    } else {
      this.broadcast(
        appendEvent(this.sql, "run.error", {
          runId: run.id,
          error: error ?? "Run failed",
          finishedAt,
        }),
      );
    }
    this.ctx.waitUntil(this.syncAgentStatus());
  }

  private async reconcileRuns() {
    const active = listRuns(this.sql).filter(
      run => run.status === "running" || run.status === "queued",
    );
    if (active.length === 0) return;
    let pending: { operationId: string }[];
    try {
      pending = await this.harness.pending();
    } catch {
      return;
    }
    const pendingIds = new Set(pending.map(op => op.operationId));
    for (const run of active) {
      if (pendingIds.has(run.id)) continue;
      const result = (await this.harness
        .session()
        .wait(run.id)
        .catch(() => ({
          status: "unanswered",
          reason: "interrupted",
        }))) as IRunOutcomeResult;
      const outcome = staleRunOutcome(result);
      this.finishStaleRun(run, outcome.status, outcome.error);
    }
  }

  private suggestionScope(thread: IThreadRow) {
    return this.env.DB.prepare(
      `SELECT w.name AS workspace_name, p.name AS project_name
       FROM workspaces w LEFT JOIN projects p ON p.id = ?
       WHERE w.id = ?`,
    )
      .bind(thread.project_id, thread.workspace_id)
      .first<ISuggestionScope>();
  }

  private async completeSuggestionText(
    thread: IThreadRow,
    plan: IThreadPlan | null,
    messages: IThreadMessage[],
    scope: ISuggestionScope | null,
  ): Promise<string> {
    const model = pickDeepSeekModel(this.models, DEFAULT_MODEL_ID);
    if (!model || !this.env.DEEPSEEK_API_KEY) return "";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await this.models.completeSimple(
        model,
        {
          systemPrompt: SUGGESTION_SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: buildSuggestionPrompt({
                thread,
                workspaceName: scope?.workspace_name ?? null,
                projectName: scope?.project_name ?? null,
                plan,
                messages,
              }),
              timestamp: Date.now(),
            },
          ],
        },
        { maxTokens: 180, temperature: 0.6, signal: controller.signal },
      );
      return response.content
        .filter(block => block.type === "text")
        .map(block => block.text)
        .join("\n");
    } catch (error) {
      console.error("thread suggestion generation failed", error);
      return "";
    } finally {
      clearTimeout(timeout);
    }
  }

  private cachedSuggestions(fingerprint: string): string[] | null {
    const cached = parseSuggestionCache(getMeta(this.sql, "suggestions:v2"));
    if (cached?.fingerprint === fingerprint) return cached.suggestions;
    return null;
  }

  private hasActiveRun() {
    return listRuns(this.sql).some(
      run => run.status === "running" || run.status === "queued",
    );
  }

  private suggestionFingerprint(
    plan: IThreadPlan | null,
    messages: IThreadMessage[],
  ) {
    const planUpdatedAt = plan ? plan.updatedAt : 0;
    const last = messages.at(-1);
    const lastId = last ? last.id : "";
    return `${lastEventSeq(this.sql)}:${planUpdatedAt}:${lastId}`;
  }

  private async suggestions() {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) {
      return Response.json({ error: "Thread not found" }, { status: 404 });
    }
    await this.ensureSeeded(thread);
    const plan = await getThreadPlan(this.env, this.threadId);
    const messages = listMessages(this.sql);
    const fingerprint = this.suggestionFingerprint(plan, messages);
    const cached = this.cachedSuggestions(fingerprint);
    if (cached) {
      return Response.json(zThreadSuggestions.parse({ suggestions: cached }));
    }
    const last = messages.at(-1);
    if (!last) return Response.json({ suggestions: [] });
    if (last.authorKind !== "agent") return Response.json({ suggestions: [] });
    if (this.hasActiveRun()) return Response.json({ suggestions: [] });
    const scope = await this.suggestionScope(thread);
    const text = await this.completeSuggestionText(
      thread,
      plan,
      messages,
      scope,
    );
    const suggestions = parseSuggestionResponse(text);
    if (suggestions.length > 0) {
      setMeta(
        this.sql,
        "suggestions:v2",
        JSON.stringify({ fingerprint, suggestions }),
      );
    }
    return Response.json(zThreadSuggestions.parse({ suggestions }));
  }

  private async snapshot(threadId: string, request: Request) {
    const thread = await getThreadById(this.env.DB, threadId);
    if (!thread)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    await this.ensureSeeded(thread);
    const summary = await getThreadSummary(this.env.DB, threadId);
    if (!summary)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    await this.reconcileRuns();
    const user = internalUser(request);
    const page = listMessagePage(this.sql, {
      limit: SNAPSHOT_MESSAGE_LIMIT,
      before: null,
    });
    const snapshot: IThreadSnapshot = {
      thread: summary,
      seq: lastEventSeq(this.sql),
      messages: page.messages,
      messagePage: { nextBefore: page.nextBefore },
      runs: mergeApprovalPartsIntoRuns(
        listRuns(this.sql),
        listApprovalRecords(this.sql),
      ),
      resourceLinks: await getResourceLinks(this.env.DB, threadId),
      presence: [
        {
          userId: user.id,
          name: user.name,
          picture: user.picture,
          color: "#18181b",
        },
      ],
      plan: (await getThreadPlan(this.env, threadId)) ?? undefined,
    };
    return Response.json(snapshot);
  }

  private async notifySummary(thread: IThreadRow, message: IThreadMessage) {
    const summary = await updateThreadSummary(this.env.DB, thread.id, {
      lastMessageAt: message.createdAt,
      lastSummary: summaryLine(messageText(message.parts) || "New activity"),
      lastAuthorName: message.authorName,
    });
    if (!summary) return;
    const events: IWorkspaceEvent[] = [
      { type: "thread.updated", thread: summary },
      {
        type: "inbox.updated",
        row: {
          threadId: summary.id,
          workspaceId: summary.workspaceId,
          threadTitle: summary.title,
          readOnly: summary.readOnly,
          lastMessageAt: summary.lastMessageAt ?? summary.createdAt,
          lastSummary: summary.lastSummary ?? "",
          lastAuthorName: summary.lastAuthorName ?? "Unknown",
        },
      },
    ];
    for (const event of events) {
      await notifyWorkspace(this.env, summary.workspaceId, event);
    }
    if (message.authorKind === "agent") {
      this.ctx.waitUntil(
        notifyThreadReply(this.env, thread, message).catch(error => {
          console.error("thread push failed", error);
        }),
      );
    }
  }

  private mentionResourceIds(message: IThreadMessage): string[] {
    const ids: string[] = [];
    for (const part of message.parts) {
      if (part.type !== "mention") continue;
      if (part.kind === "user" || part.kind === "site") continue;
      ids.push(part.id);
    }
    return ids;
  }

  private mentionUserIds(message: IThreadMessage): string[] {
    const ids = new Set<string>();
    for (const part of message.parts) {
      if (part.type === "mention" && part.kind === "user") ids.add(part.id);
    }
    ids.delete(message.authorId ?? "");
    return [...ids];
  }

  private async autoLinkMentions(thread: IThreadRow, message: IThreadMessage) {
    const ids = this.mentionResourceIds(message);
    if (ids.length === 0) return;
    const inserted = await linkMentionedResources(this.env.DB, {
      threadId: thread.id,
      workspaceId: thread.workspace_id,
      resourceIds: ids,
      addedBy: message.authorId ?? message.authorName,
    });
    if (inserted.length === 0) return;
    const resourceLinks = await getResourceLinks(this.env.DB, thread.id);
    this.broadcast(
      appendEvent(this.sql, "thread.resources.updated", { resourceLinks }),
    );
  }

  private async pushMentionNotifications(
    thread: IThreadRow,
    message: IThreadMessage,
  ) {
    const mentioned = new Set(this.mentionUserIds(message));
    if (mentioned.size === 0) return;
    const collaborators = await getThreadCollaborators(
      this.env.DB,
      thread.id,
      thread.created_by,
    );
    const recipientIds = collaborators
      .map(collaborator => collaborator.userId)
      .filter(userId => mentioned.has(userId));
    if (recipientIds.length === 0) return;
    const body = messageText(message.parts);
    this.ctx.waitUntil(
      notifyMentions(this.env, thread, {
        actorName: message.authorName,
        recipientIds,
        body,
      }).catch(error => {
        console.error("mention push failed", error);
      }),
    );
  }

  private startRun(
    thread: IThreadRow,
    requestId: string,
    message: IThreadMessage,
    userInput: UserMessage["content"],
    options?: {
      runId?: string;
      submitOptions?: Pick<PiSubmitOptions, "entry" | "onAbort">;
      commentReply?: ICommentRunHooks;
    },
  ) {
    this.activeWorkspaceId = thread.workspace_id;
    this.activeThreadReadOnly = Boolean(thread.read_only);
    this.syncBoardToolDeps();
    const runId = options?.runId ?? crypto.randomUUID();
    const task = runPiTurn({
      env: this.env,
      sql: this.sql,
      harness: () => this.harness,
      thread,
      runId,
      requestId,
      userMessageId: message.id,
      userInput,
      resolveModel: () => this.resolveModelSettings(),
      broadcast: event => this.broadcast(event),
      onActivityChange: () => {
        this.ctx.waitUntil(this.syncAgentStatus());
      },
      commitSummary: msg => this.notifySummary(thread, msg),
      submitOptions: options?.submitOptions,
      commentReply: options?.commentReply,
    }).catch(error => {
      console.error(error instanceof Error ? error.stack : error);
      const failureMessage =
        error instanceof Error ? error.message : "Could not start the run";
      void Promise.resolve(
        options?.commentReply?.onFinish({
          status: "error",
          text: null,
          error: failureMessage,
        }),
      ).catch(() => undefined);
      this.ctx.waitUntil(this.syncAgentStatus());
    });
    this.ctx.waitUntil(task);
    return runId;
  }

  private async postMessage(threadId: string, request: Request) {
    const thread = await getThreadById(this.env.DB, threadId);
    if (!thread)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    if (thread.read_only)
      return Response.json({ error: "Thread is read-only" }, { status: 403 });
    const isPrincipal = request.headers.get("x-shell-principal") === "true";
    if (thread.kind === "cos" && !isPrincipal) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = (await request.json()) as ISendBody;
    const existing = findMessageByMutation(this.sql, body.clientMutationId);
    if (existing) {
      return duplicateMessageResponse(existing, body.clientMutationId);
    }
    await this.ensureSeeded(thread);
    await this.reconcileRuns();
    const user = internalUser(request);
    this.activeActor = { id: user.id, name: user.name };
    this.activePrincipal = isPrincipal;
    const message: Omit<IThreadMessage, "seq"> = {
      id: `m-${crypto.randomUUID()}`,
      threadId,
      authorKind: "user",
      authorId: user.id,
      authorName: user.name,
      authorPicture: user.picture,
      parts: body.parts,
      runId: null,
      clientMutationId: body.clientMutationId,
      createdAt: Date.now(),
    };
    const created = appendMessage(this.sql, message);
    this.broadcast(created.event);
    await this.autoLinkMentions(thread, created.message);
    await this.pushMentionNotifications(thread, created.message);
    await this.notifySummary(thread, created.message);
    const userInput = await contentFromParts(
      this.env,
      threadId,
      created.message.parts,
    );
    this.startRun(thread, body.clientMutationId, created.message, userInput);
    return Response.json({
      clientMutationId: body.clientMutationId,
      messageId: created.message.id,
      seq: created.message.seq,
    });
  }

  private async cancelRun(runId: string) {
    const ok = await this.harness
      .session()
      .abort(runId)
      .catch(() => false);
    this.cancelPendingApprovals(runId, "Run stopped");
    return Response.json({ ok });
  }

  private async resolveApprovalRoute(approvalId: string, request: Request) {
    const parsed = zApprovalDecisionInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid approval decision" },
        { status: 400 },
      );
    }
    const actor = internalUser(request);
    const result = await this.resolveApproval(
      approvalId,
      parsed.data.decision,
      parsed.data.reason,
      actor,
    );
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json({
      ok: true,
      approval: result.approval,
      duplicate: result.duplicate,
    });
  }

  private async sendApprovalSignal(
    record: IApprovalRecord,
    decision: "approved" | "denied",
    reason: string | undefined,
    actor: { id: string; name: string },
  ): Promise<SignalResult | null> {
    try {
      return await this.harness.signal(
        Number(record.taskId) as TaskId,
        ApprovalSignal,
        record.signalKey,
        {
          allow: decision === "approved",
          by: actor.name,
          ...(reason ? { reason } : {}),
        },
      );
    } catch {
      return null;
    }
  }

  private auditDeliveredApproval(
    updated: IApprovalRecord | null,
    signal: SignalResult,
    targetStatus: IApprovalStatus,
    actor: { id: string; name: string },
  ) {
    if (!updated || signal !== "delivered") return;
    this.ctx.waitUntil(
      this.auditApproval(
        updated,
        targetStatus === "approved" ? "approval.approved" : "approval.denied",
        { id: actor.id, name: actor.name, email: "", picture: null },
      ),
    );
  }

  private finishApprovalSignal(
    record: IApprovalRecord,
    signal: SignalResult | null,
    targetStatus: IApprovalStatus,
    reason: string | undefined,
    actor: { id: string; name: string },
  ): IApprovalResolutionResult {
    if (!signal) {
      return {
        ok: false,
        error: "Could not deliver approval decision",
        status: 503,
      };
    }
    if (signal === "delivered" || signal === "duplicate") {
      const updated = this.settleApproval(
        record.approvalId,
        targetStatus,
        actor.name,
        reason ?? null,
      );
      this.auditDeliveredApproval(updated, signal, targetStatus, actor);
      return updated
        ? {
            ok: true,
            approval: approvalPartOf(updated),
            duplicate: signal === "duplicate",
          }
        : { ok: false, error: "Approval not found", status: 404 };
    }
    if (signal === "closed" || signal === "not_found") {
      this.settleApproval(
        record.approvalId,
        "cancelled",
        null,
        "Approval request is no longer active",
      );
      return {
        ok: false,
        error: "Approval request is no longer active",
        status: 409,
      };
    }
    return { ok: false, error: "Invalid approval decision", status: 400 };
  }

  private async deliverApproval(
    record: IApprovalRecord,
    decision: "approved" | "denied",
    targetStatus: IApprovalStatus,
    reason: string | undefined,
    actor: { id: string; name: string },
  ): Promise<IApprovalResolutionResult> {
    const signal = await this.sendApprovalSignal(
      record,
      decision,
      reason,
      actor,
    );
    return this.finishApprovalSignal(
      record,
      signal,
      targetStatus,
      reason,
      actor,
    );
  }

  private async resolveApproval(
    approvalId: string,
    decision: "approved" | "denied",
    reason: string | undefined,
    actor: { id: string; name: string },
  ): Promise<IApprovalResolutionResult> {
    const record = getApprovalRecord(this.sql, approvalId);
    if (!record) {
      return { ok: false, error: "Approval not found", status: 404 };
    }
    const targetStatus: IApprovalStatus =
      decision === "approved" ? "approved" : "denied";
    if (record.status !== "pending") {
      return record.status === targetStatus
        ? {
            ok: true,
            approval: approvalPartOf(record),
            duplicate: true,
          }
        : { ok: false, error: "Approval already resolved", status: 409 };
    }
    if (Date.now() >= record.expiresAt) {
      this.settleApproval(
        record.approvalId,
        "expired",
        null,
        "Approval expired",
      );
      return { ok: false, error: "Approval expired", status: 410 };
    }
    return this.deliverApproval(record, decision, targetStatus, reason, actor);
  }

  private handleWebSocket(request: Request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const uiBridge = new URL(request.url).pathname.endsWith("/ui-bridge/ws");
    server.serializeAttachment({
      kind: uiBridge ? "ui" : "thread",
      user: internalUser(request),
      principal: request.headers.get("x-shell-principal") === "true",
    });
    this.ctx.acceptWebSocket(server);
    if (uiBridge) {
      server.send(JSON.stringify({ type: "ui_ready" }));
      return new Response(null, { status: 101, webSocket: client });
    }
    const after = Number(new URL(request.url).searchParams.get("after") ?? 0);
    for (const event of listEvents(
      this.sql,
      Number.isFinite(after) ? after : 0,
    )) {
      server.send(JSON.stringify(event));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private callUiTool(
    tool: "snapshot" | "query" | "act",
    input: unknown,
  ): Promise<unknown> {
    const socket = this.ctx.getWebSockets().find(candidate => {
      const meta = candidate.deserializeAttachment() as {
        kind?: string;
        user?: { id?: string };
      } | null;
      return (
        meta?.kind === "ui" &&
        meta.user?.id === this.activeActor.id &&
        candidate.readyState === WebSocket.OPEN
      );
    });
    if (!socket) {
      return Promise.reject(
        new Error("No Breezy tab is connected for the current user"),
      );
    }
    const callId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.uiPending.delete(callId);
        reject(new Error("The open tab did not respond in time"));
      }, 15_000);
      this.uiPending.set(callId, { resolve, reject, timer, socket });
      try {
        socket.send(
          JSON.stringify({ type: "ui_tool_call", callId, tool, input }),
        );
      } catch (error) {
        clearTimeout(timer);
        this.uiPending.delete(callId);
        reject(
          error instanceof Error ? error : new Error("Could not reach the tab"),
        );
      }
    });
  }

  private settleUiCall(
    socket: WebSocket,
    frame: {
      callId?: string;
      ok?: boolean;
      result?: unknown;
      error?: string;
    },
  ) {
    if (!frame.callId) return;
    const pending = this.uiPending.get(frame.callId);
    if (!pending || pending.socket !== socket) return;
    clearTimeout(pending.timer);
    this.uiPending.delete(frame.callId);
    if (frame.ok) pending.resolve(frame.result);
    else pending.reject(new Error(frame.error ?? "UI action failed"));
  }

  private async createAgentCommentReply(input: {
    artifactId: string;
    versionId: string | null;
    parentId: string;
  }) {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) throw new Error("Thread not found");
    const comment = await createArtifactComment(this.env, {
      artifactId: input.artifactId,
      workspaceId: thread.workspace_id,
      threadId: this.threadId,
      versionId: input.versionId,
      authorUserId: AGENT_AUTHOR_USER_ID,
      body: COMMENT_AGENT_START_BODY,
      parentId: input.parentId,
      anchor: {},
    });
    this.broadcast(
      appendEvent(this.sql, "artifact.comment.created", { comment }),
    );
    return comment;
  }

  private async updateAgentCommentReply(
    artifactId: string,
    commentId: string,
    body: string,
  ) {
    const comment = await updateArtifactCommentBody(this.env, {
      artifactId,
      commentId,
      authorUserId: AGENT_AUTHOR_USER_ID,
      body,
    });
    if (!comment) return;
    this.broadcast(
      appendEvent(this.sql, "artifact.comment.updated", { comment }),
    );
  }

  private commentRunReporter(
    artifactId: string,
    commentId: string,
  ): ICommentRunHooks {
    let chain: Promise<void> = Promise.resolve();
    let lastBody = "";
    const enqueue = (body: string) => {
      if (!body || body === lastBody) return chain;
      lastBody = body;
      chain = chain
        .then(() => this.updateAgentCommentReply(artifactId, commentId, body))
        .catch(error => {
          console.error("artifact comment agent update failed", error);
        });
      return chain;
    };
    return {
      onProgress: text => {
        void enqueue(commentAgentProgressBody(text));
      },
      onFinish: async input => {
        await enqueue(commentAgentFinalBody(input));
      },
    };
  }

  private appendCommentNotice(text: string, event = "artifact.comment") {
    const parts: IThreadMessage["parts"] = [{ type: "system", text, event }];
    const created = appendMessage(this.sql, {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "system",
      authorId: null,
      authorName: "",
      parts,
      runId: null,
      createdAt: Date.now(),
    });
    this.broadcast(created.event);
    return created.message;
  }

  private boardCommentRunReporter(
    boardId: string,
    commentThreadId: string,
    messageId: string,
  ): ICommentRunHooks {
    let chain: Promise<void> = Promise.resolve();
    let lastBody = "";
    const enqueue = (body: string) => {
      if (!body || body === lastBody) return chain;
      lastBody = body;
      chain = chain
        .then(async () => {
          await updateAgentBoardCommentReply(this.env, {
            boardId,
            threadId: commentThreadId,
            messageId,
            body,
          });
        })
        .catch(error => {
          console.error("board comment agent update failed", error);
        });
      return chain;
    };
    return {
      onProgress: text => {
        void enqueue(commentAgentProgressBody(text));
      },
      onFinish: async input => {
        await enqueue(commentAgentFinalBody(input));
      },
    };
  }

  private boardLinkedToThread(boardId: string) {
    return this.env.DB.prepare(
      `SELECT r.id, r.name AS title
       FROM resources r
       JOIN boards b ON b.resource_id = r.id
       JOIN thread_resource_links l ON l.resource_id = r.id
       WHERE r.id = ? AND l.thread_id = ? AND r.kind = 'jam_board'
         AND r.archived_at IS NULL`,
    )
      .bind(boardId, this.threadId)
      .first<{ id: string; title: string }>();
  }

  private async triggerBoardCommentAgent(request: Request) {
    const parsed = zBoardCommentAgentRequest.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid board comment agent request" },
        { status: 400 },
      );
    }
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) {
      return Response.json({ error: "Thread not found" }, { status: 404 });
    }
    if (thread.read_only) {
      return Response.json({ error: "Thread is read-only" }, { status: 403 });
    }
    const board = await this.boardLinkedToThread(parsed.data.boardId);
    if (!board) {
      return Response.json({ error: "Board not found" }, { status: 404 });
    }
    const user = internalUser(request);
    this.activeActor = { id: user.id, name: user.name };
    this.activePrincipal = request.headers.get("x-shell-principal") === "true";
    await this.ensureSeeded(thread);
    await this.reconcileRuns();
    const input = parsed.data;
    const existingRun = this.existingBoardCommentRun(input.triggerMessageId);
    if (existingRun) return Response.json({ ok: true, ...existingRun });
    const reply = await addAgentBoardCommentReply(this.env, {
      boardId: board.id,
      threadId: input.commentThreadId,
      body: COMMENT_AGENT_START_BODY,
    }).catch(() => null);
    if (!reply) {
      return Response.json({ error: "Comment not found" }, { status: 404 });
    }
    const runId = this.startBoardCommentRun(
      thread,
      board,
      input,
      reply.message.id,
    );
    this.recordBoardCommentRun(input.triggerMessageId, runId, reply.message.id);
    return Response.json({ ok: true, runId, replyCommentId: reply.message.id });
  }

  private existingBoardCommentRun(triggerMessageId: string) {
    const row = this.sql
      .exec<{ run_id: string; reply_message_id: string }>(
        `SELECT run_id, reply_message_id FROM board_comment_agent_runs
         WHERE trigger_message_id = ?`,
        triggerMessageId,
      )
      .toArray()[0];
    return row
      ? { runId: row.run_id, replyCommentId: row.reply_message_id }
      : null;
  }

  private recordBoardCommentRun(
    triggerMessageId: string,
    runId: string,
    replyMessageId: string,
  ) {
    this.sql.exec(
      `INSERT OR REPLACE INTO board_comment_agent_runs
        (trigger_message_id, run_id, reply_message_id, created_at)
       VALUES (?, ?, ?, ?)`,
      triggerMessageId,
      runId,
      replyMessageId,
      Date.now(),
    );
  }

  private startBoardCommentRun(
    thread: IThreadRow,
    board: { id: string; title: string },
    input: IBoardCommentAgentRequest,
    replyMessageId: string,
  ) {
    const notice = this.appendCommentNotice(
      `${input.authorName} commented on “${board.title}”: ${input.body}`,
      "board.comment",
    );
    return this.startRun(
      thread,
      `board-comment-agent:${input.triggerMessageId}`,
      notice,
      boardCommentAgentPrompt({ ...input, boardTitle: board.title }),
      {
        commentReply: this.boardCommentRunReporter(
          board.id,
          input.commentThreadId,
          replyMessageId,
        ),
      },
    );
  }

  private async triggerCommentAgent(request: Request) {
    const parsed = zCommentAgentRequest.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid comment agent request" },
        { status: 400 },
      );
    }
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread) {
      return Response.json({ error: "Thread not found" }, { status: 404 });
    }
    if (thread.read_only) {
      return Response.json({ error: "Thread is read-only" }, { status: 403 });
    }
    const artifact = await this.env.DB.prepare(
      "SELECT id FROM artifacts WHERE id = ? AND thread_id = ?",
    )
      .bind(parsed.data.artifactId, this.threadId)
      .first<{ id: string }>();
    if (!artifact) {
      return Response.json({ error: "Artifact not found" }, { status: 404 });
    }
    const user = internalUser(request);
    this.activeActor = { id: user.id, name: user.name };
    this.activePrincipal = request.headers.get("x-shell-principal") === "true";
    await this.ensureSeeded(thread);
    await this.reconcileRuns();
    const input = parsed.data;
    const reply = await this.createAgentCommentReply({
      artifactId: input.artifactId,
      versionId: input.versionId,
      parentId: input.rootCommentId,
    });
    const notice = this.appendCommentNotice(
      `${input.authorName} commented on “${input.artifactTitle}”: ${input.body}`,
    );
    const runId = this.startRun(
      thread,
      `comment-agent:${input.triggerCommentId}`,
      notice,
      commentAgentPrompt(input),
      { commentReply: this.commentRunReporter(input.artifactId, reply.id) },
    );
    return Response.json({ ok: true, runId, replyCommentId: reply.id });
  }

  private async appendInternalEvent(request: Request) {
    const parsed = z
      .union([
        z.object({
          type: z.enum([
            "artifact.comment.created",
            "artifact.comment.updated",
          ]),
          comment: zArtifactComment,
        }),
        z.object({
          type: z.literal("thread.resources.updated"),
          resourceLinks: z.array(zThreadResourceLink),
        }),
      ])
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "Invalid event" }, { status: 400 });
    }
    const event =
      parsed.data.type === "thread.resources.updated"
        ? appendEvent(this.sql, parsed.data.type, {
            resourceLinks: parsed.data.resourceLinks,
          })
        : appendEvent(this.sql, parsed.data.type, {
            comment: parsed.data.comment,
          });
    this.broadcast(event);
    return Response.json(event);
  }

  private async appendSystemMessage(request: Request) {
    const parsed = zSystemMessageBody.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid system message" },
        { status: 400 },
      );
    }
    const { text, event, clientMutationId } = parsed.data;
    if (clientMutationId) {
      const existing = findMessageByMutation(this.sql, clientMutationId);
      if (existing) return Response.json(existing);
    }
    const parts: IThreadMessage["parts"] = [
      { type: "system", text, ...(event ? { event } : {}) },
    ];
    const created = appendMessage(this.sql, {
      id: `m-${crypto.randomUUID()}`,
      threadId: this.threadId,
      authorKind: "system",
      authorId: null,
      authorName: "",
      parts,
      runId: null,
      ...(clientMutationId ? { clientMutationId } : {}),
      createdAt: Date.now(),
    });
    this.broadcast(created.event);
    return Response.json(created.message, { status: 201 });
  }

  private handlePost(threadId: string, request: Request, pathname: string) {
    if (pathname.startsWith("/approvals/")) {
      return this.resolveApprovalRoute(
        decodeURIComponent(pathname.slice("/approvals/".length)),
        request,
      );
    }
    if (pathname.endsWith("/events")) return this.appendInternalEvent(request);
    if (pathname.endsWith("/comment-agent")) {
      return this.triggerCommentAgent(request);
    }
    if (pathname.endsWith("/board-comment-agent")) {
      return this.triggerBoardCommentAgent(request);
    }
    if (pathname.endsWith("/system-messages")) {
      return this.appendSystemMessage(request);
    }
    if (pathname.endsWith("/messages"))
      return this.postMessage(threadId, request);
    if (pathname.endsWith("/cancel")) return this.cancelRoute(request);
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private async cancelRoute(request: Request) {
    const body = (await request.json()) as { runId?: string };
    return body.runId
      ? await this.cancelRun(body.runId)
      : Response.json({ error: "Missing runId" }, { status: 400 });
  }

  private async messagePage(request: Request) {
    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get("limit") ?? 50);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
      : 50;
    const rawBefore = url.searchParams.get("before");
    const parsedBefore = rawBefore === null ? null : Number(rawBefore);
    const before =
      parsedBefore !== null &&
      Number.isFinite(parsedBefore) &&
      parsedBefore >= 0
        ? Math.floor(parsedBefore)
        : null;
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (thread) await this.ensureSeeded(thread);
    return Response.json(listMessagePage(this.sql, { limit, before }));
  }

  private async handleGet(threadId: string, request: Request, url: URL) {
    if (url.pathname.endsWith("/snapshot")) {
      return this.snapshot(threadId, request);
    }
    if (url.pathname.endsWith("/suggestions")) {
      return this.suggestions();
    }
    if (url.pathname.endsWith("/messages")) {
      return this.messagePage(request);
    }
    return null;
  }

  async fetch(request: Request): Promise<Response> {
    const threadId = request.headers.get("x-shell-thread-id");
    if (!threadId)
      return Response.json({ error: "Missing thread" }, { status: 400 });
    this.threadId = threadId;
    const upgrade = request.headers.get("upgrade");
    if (upgrade?.toLowerCase() === "websocket")
      return this.handleWebSocket(request);
    const url = new URL(request.url);
    const scheduleResponse = await this.handleScheduleRequest(request, url);
    if (scheduleResponse) return scheduleResponse;
    if (request.method === "GET") {
      const response = await this.handleGet(threadId, request, url);
      if (response) return response;
    }
    if (request.method === "POST")
      return this.handlePost(threadId, request, url.pathname);
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private replay(socket: WebSocket, after: number) {
    for (const event of listEvents(this.sql, after)) {
      socket.send(JSON.stringify(event));
    }
  }

  private handleApprovalFrame(
    socket: WebSocket,
    frame: {
      approvalId: string;
      decision?: "approved" | "denied";
      reason?: string;
    },
  ) {
    if (frame.decision !== "approved" && frame.decision !== "denied") {
      return;
    }
    const meta = socket.deserializeAttachment() as {
      user?: { id: string; name: string };
      principal?: boolean;
    } | null;
    if (!meta?.user || !meta.principal) {
      socket.send(
        JSON.stringify({
          type: "error",
          message: "Only the principal can resolve approvals",
        }),
      );
      return;
    }
    void this.resolveApproval(
      frame.approvalId,
      frame.decision,
      frame.reason,
      meta.user,
    ).then(result => {
      if (!result.ok) {
        socket.send(JSON.stringify({ type: "error", message: result.error }));
      }
    });
  }

  private handleUiFrame(socket: WebSocket, frame: IThreadSocketFrame) {
    if (frame.type === "ui_tool_result") this.settleUiCall(socket, frame);
    if (frame.type !== "ui_ping") return;
    try {
      socket.send(JSON.stringify({ type: "ui_pong" }));
    } catch {
      // Closing socket.
    }
  }

  private handleThreadFrame(socket: WebSocket, frame: IThreadSocketFrame) {
    if (frame.type === "subscribe") {
      this.replay(socket, typeof frame.after === "number" ? frame.after : 0);
    }
    if (frame.type === "cancel_run" && frame.runId) {
      void this.cancelRun(frame.runId);
    }
    if (frame.type === "resolve_approval" && frame.approvalId) {
      this.handleApprovalFrame(socket, {
        approvalId: frame.approvalId,
        decision: frame.decision,
        reason: frame.reason,
      });
    }
  }

  private handleFrame(socket: WebSocket, message: string) {
    let frame: IThreadSocketFrame;
    try {
      frame = JSON.parse(message);
    } catch {
      return;
    }
    const meta = socket.deserializeAttachment() as { kind?: string } | null;
    if (meta?.kind === "ui") {
      this.handleUiFrame(socket, frame);
      return;
    }
    this.handleThreadFrame(socket, frame);
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === "string") this.handleFrame(socket, message);
  }

  webSocketClose(socket: WebSocket) {
    for (const [callId, pending] of this.uiPending) {
      if (pending.socket !== socket) continue;
      clearTimeout(pending.timer);
      this.uiPending.delete(callId);
      pending.reject(new Error("The Breezy tab disconnected"));
    }
    try {
      socket.close();
    } catch {
      // Already closed.
    }
  }
}
