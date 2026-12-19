import { assistSetup } from "../onboarding/assist";
import { Hono, type Context } from "hono";
import {
  zOnboarding,
  zSetupHelp,
  zOnboardingDraft,
  zOnboardingPatch,
  zProfile,
  type IOnboarding,
  type IOnboardingDraft,
  type IOnboardingPatch,
  type IOnboardingStep,
  type IOnboardingTopic,
  type IProfile,
} from "../contracts/onboarding";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";

export const onboarding = new Hono<AppEnv>();
const path = "/workspaces/:workspaceId/onboarding";
const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const AUTO_START_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const FLOW_VERSION = 1;

type IOnboardingRow = {
  workspace_id: string;
  user_id: string;
  flow_version: number;
  step: string;
  status: string;
  skipped_json: string;
  draft_json: string;
  profile_json: string;
  revision: number;
  created_at: number;
  updated_at: number;
};

const defaultRecord = (autoStart = false): IOnboarding => ({
  revision: 0,
  flowVersion: FLOW_VERSION,
  step: "welcome",
  status: "not_started",
  skipped: [],
  draft: {},
  profile: {},
  autoStart,
});

const parseJson = <T>(
  value: string,
  parse: (input: unknown) => T | null,
  fallback: T,
) => {
  try {
    const result = parse(JSON.parse(value));
    return result ?? fallback;
  } catch {
    return fallback;
  }
};

const parseProfile = (value: string): IProfile =>
  parseJson(
    value,
    input => {
      const result = zProfile.safeParse(input);
      return result.success ? result.data : null;
    },
    {},
  );

const parseDraft = (value: string): IOnboardingDraft =>
  parseJson(
    value,
    input => {
      const result = zOnboardingDraft.safeParse(input);
      return result.success ? result.data : null;
    },
    {},
  );

const parseTopics = (value: string): IOnboardingTopic[] =>
  parseJson(
    value,
    input => {
      const result = zOnboarding.shape.skipped.safeParse(input);
      return result.success ? result.data : null;
    },
    [],
  );

const stepOf = (value: string): IOnboardingStep => {
  const parsed = zOnboarding.shape.step.safeParse(value);
  return parsed.success ? parsed.data : "welcome";
};

const toRecord = (row: IOnboardingRow, autoStart: boolean): IOnboarding => ({
  revision: row.revision,
  flowVersion: row.flow_version,
  step: stepOf(row.step),
  status:
    row.status === "completed" || row.status === "dismissed"
      ? row.status
      : "in_progress",
  skipped: parseTopics(row.skipped_json),
  draft: parseDraft(row.draft_json),
  profile: parseProfile(row.profile_json),
  autoStart,
});

const readRow = (c: Context<AppEnv>, workspaceId: string, userId: string) =>
  c.env.DB.prepare(
    "SELECT * FROM onboarding_profiles WHERE workspace_id = ? AND user_id = ?",
  )
    .bind(workspaceId, userId)
    .first<IOnboardingRow>();

const workspaceIsNew = async (c: Context<AppEnv>, workspaceId: string) => {
  const row = await c.env.DB.prepare(
    "SELECT created_at FROM workspaces WHERE id = ?",
  )
    .bind(workspaceId)
    .first<{ created_at: number }>();
  return Boolean(row && Date.now() - row.created_at <= AUTO_START_WINDOW_MS);
};

const expireIfStale = async (
  c: Context<AppEnv>,
  row: IOnboardingRow,
): Promise<IOnboardingRow> => {
  if (row.status !== "in_progress") return row;
  if (Date.now() - row.updated_at < DRAFT_TTL_MS) return row;
  const revision = row.revision + 1;
  const now = Date.now();
  await c.env.DB.prepare(
    `UPDATE onboarding_profiles
     SET flow_version = ?, step = 'welcome', status = 'dismissed',
         skipped_json = '[]', draft_json = '{}', revision = ?, updated_at = ?
     WHERE workspace_id = ? AND user_id = ? AND revision = ?`,
  )
    .bind(
      FLOW_VERSION,
      revision,
      now,
      row.workspace_id,
      row.user_id,
      row.revision,
    )
    .run();
  return {
    ...row,
    flow_version: FLOW_VERSION,
    step: "welcome",
    status: "dismissed",
    skipped_json: "[]",
    draft_json: "{}",
    revision,
    updated_at: now,
  };
};

const conflict = async (
  c: Context<AppEnv>,
  workspaceId: string,
  userId: string,
  error: string,
  autoStart = false,
) => {
  const row = await readRow(c, workspaceId, userId);
  const current = row ? toRecord(row, autoStart) : defaultRecord(autoStart);
  return c.json({ error, current }, 409);
};

const assistPath = `${path}/assist` as const;
onboarding.post(assistPath, async c => {
  c.header("Cache-Control", "private, no-store");
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("workspaceId"),
  );
  if (!access) return c.json({ error: "Workspace access required" }, 403);
  const parsed = zSetupHelp.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid writing request" }, 400);
  const suggestion = await assistSetup(
    c.env.DEEPSEEK_API_KEY,
    parsed.data,
    access.isPrincipal,
  );
  return c.json({ suggestion });
});

onboarding.use(path, async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("workspaceId"),
  );
  if (!access) return c.json({ error: "Workspace access required" }, 403);
  await next();
});

onboarding.get(path, async c => {
  const workspaceId = c.req.param("workspaceId");
  const userId = c.get("userId");
  const access = await getWorkspaceAccess(c.env.DB, userId, workspaceId);
  const autoStart =
    access?.role === "principal" && (await workspaceIsNew(c, workspaceId));
  const row = await readRow(c, workspaceId, userId);
  if (!row) return c.json(zOnboarding.parse(defaultRecord(autoStart)));
  const current = await expireIfStale(c, row);
  return c.json(zOnboarding.parse(toRecord(current, false)));
});

const isForbiddenStep = (
  role: "principal" | "member",
  step: IOnboardingStep | undefined,
) => role !== "principal" && (step === "style" || step === "invite");

const insertRecord = async (
  c: Context<AppEnv>,
  workspaceId: string,
  userId: string,
  body: IOnboardingPatch,
) => {
  const now = Date.now();
  const draft = {
    flowVersion: body.flowVersion ?? FLOW_VERSION,
    step: body.step ?? "welcome",
    status: body.status ?? "in_progress",
    skipped: body.skipped ?? [],
    draft: body.draft ?? {},
    profile: body.profile ?? {},
  };
  const saved = await c.env.DB.prepare(
    `INSERT INTO onboarding_profiles
      (workspace_id, user_id, flow_version, step, status, skipped_json,
       draft_json, profile_json, revision, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT DO NOTHING`,
  )
    .bind(
      workspaceId,
      userId,
      draft.flowVersion,
      draft.step,
      draft.status,
      JSON.stringify(draft.skipped),
      JSON.stringify(draft.draft),
      JSON.stringify(draft.profile),
      now,
      now,
    )
    .run();
  if (!saved.meta.changes) return null;
  return {
    revision: 1,
    flowVersion: draft.flowVersion,
    step: draft.step,
    status: draft.status,
    skipped: draft.skipped,
    draft: draft.draft,
    profile: draft.profile,
    autoStart: false,
  } satisfies IOnboarding;
};

const recordStatus = (
  row: IOnboardingRow,
  status?: IOnboardingPatch["status"],
) => {
  if (status) return status;
  return row.status === "completed" || row.status === "dismissed"
    ? row.status
    : "in_progress";
};

const updateRecord = async (
  c: Context<AppEnv>,
  row: IOnboardingRow,
  body: IOnboardingPatch,
) => {
  const next = {
    flowVersion: body.flowVersion ?? row.flow_version,
    step: body.step ?? stepOf(row.step),
    status: recordStatus(row, body.status),
    skipped: body.skipped ?? parseTopics(row.skipped_json),
    draft: body.draft ?? parseDraft(row.draft_json),
    profile: body.profile ?? parseProfile(row.profile_json),
    revision: row.revision + 1,
  };
  const saved = await c.env.DB.prepare(
    `UPDATE onboarding_profiles
     SET flow_version = ?, step = ?, status = ?, skipped_json = ?,
         draft_json = ?, profile_json = ?, revision = ?, updated_at = ?
     WHERE workspace_id = ? AND user_id = ? AND revision = ?`,
  )
    .bind(
      next.flowVersion,
      next.step,
      next.status,
      JSON.stringify(next.skipped),
      JSON.stringify(next.draft),
      JSON.stringify(next.profile),
      next.revision,
      Date.now(),
      row.workspace_id,
      row.user_id,
      row.revision,
    )
    .run();
  return saved.meta.changes
    ? ({ ...next, autoStart: false } satisfies IOnboarding)
    : null;
};

const savePatch = async (
  c: Context<AppEnv>,
  workspaceId: string,
  userId: string,
  body: IOnboardingPatch,
) => {
  if (body.revision === 0) {
    const created = await insertRecord(c, workspaceId, userId, body);
    return created;
  }
  const row = await readRow(c, workspaceId, userId);
  if (!row) return null;
  const current = await expireIfStale(c, row);
  if (current.revision !== body.revision) return null;
  return updateRecord(c, current, body);
};

const conflictText = "Profile changed elsewhere. Reopen setup to review it.";

onboarding.patch(path, async c => {
  const result = zOnboardingPatch.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!result.success) return c.json({ error: "Invalid setup update" }, 400);
  const workspaceId = c.req.param("workspaceId");
  const userId = c.get("userId");
  const access = await getWorkspaceAccess(c.env.DB, userId, workspaceId);
  if (!access) return c.json({ error: "Workspace access required" }, 403);
  if (isForbiddenStep(access.role, result.data.step)) {
    return c.json({ error: "Setup step is principal-only" }, 403);
  }
  const saved = await savePatch(c, workspaceId, userId, result.data);
  if (!saved) return conflict(c, workspaceId, userId, conflictText);
  return c.json(zOnboarding.parse(saved));
});
