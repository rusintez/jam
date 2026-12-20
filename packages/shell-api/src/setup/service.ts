import {
  zWorkspaceSetup,
  type ISetupAction,
  type ISetupActionId,
  type ISetupPreferencesPatch,
  type IWorkspaceSetup,
} from "../contracts";
import type { Env } from "../env";

type ISetupPrefsRow = {
  workspace_id: string;
  user_id: string;
  hidden: number;
  collapsed: number;
  skipped_json: string;
  revision: number;
  created_at: number;
  updated_at: number;
};

type IThreadFactRow = {
  id: string;
  project_id: string | null;
  last_message_at: number | null;
  created_at: number;
};

type ISetupFacts = {
  threadId: string | null;
  projectId: string | null;
  brand: boolean;
  inviteThreadId: string | null;
  linkReady: boolean;
  completed: Set<ISetupActionId>;
};

type IPreferenceValues = {
  revision: number;
  hidden: boolean;
  collapsed: boolean;
  rawSkipped: ISetupActionId[];
};

const ACTION_ORDER: ISetupActionId[] = ["thread", "project", "brand", "invite"];

const parseSkipped = (value: string): ISetupActionId[] => {
  try {
    const parsed = zWorkspaceSetup.shape.skipped.safeParse(JSON.parse(value));
    return parsed.success ? [...new Set(parsed.data)] : [];
  } catch {
    return [];
  }
};

const loadEligibleThreads = (env: Env, workspaceId: string) =>
  env.DB.prepare(
    `SELECT id, project_id, last_message_at, created_at
     FROM threads
     WHERE workspace_id = ? AND kind = 'thread' AND read_only = 0
     ORDER BY COALESCE(last_message_at, created_at) DESC, created_at DESC`,
  )
    .bind(workspaceId)
    .all<IThreadFactRow>();

const loadProjectIds = (env: Env, workspaceId: string) =>
  env.DB.prepare(
    "SELECT id FROM projects WHERE workspace_id = ? ORDER BY created_at DESC",
  )
    .bind(workspaceId)
    .all<{ id: string }>();

type IMemberEvidenceRow = { thread_id: string; at: number };
type IInviteEvidenceRow = {
  thread_id: string;
  at: number;
  has_link: number;
};

const loadMemberEvidence = (env: Env, workspaceId: string, userId: string) =>
  env.DB.prepare(
    `SELECT tm.thread_id AS thread_id, MAX(tm.created_at) AS at
     FROM thread_members tm JOIN threads t ON t.id = tm.thread_id
     WHERE t.workspace_id = ? AND t.kind = 'thread' AND t.read_only = 0
       AND tm.user_id != ?
     GROUP BY tm.thread_id
     ORDER BY at DESC`,
  )
    .bind(workspaceId, userId)
    .all<IMemberEvidenceRow>();

const loadInviteEvidenceRows = (env: Env, workspaceId: string) =>
  env.DB.prepare(
    `SELECT i.thread_id AS thread_id, MAX(i.expires_at) AS at,
            MAX(CASE WHEN i.kind = 'link' THEN 1 ELSE 0 END) AS has_link
     FROM invites i JOIN threads t ON t.id = i.thread_id
     WHERE i.workspace_id = ? AND i.expires_at > ?
       AND t.kind = 'thread' AND t.read_only = 0
       AND (i.kind = 'link' OR i.accepted_at IS NULL)
     GROUP BY i.thread_id
     ORDER BY at DESC`,
  )
    .bind(workspaceId, Date.now())
    .all<IInviteEvidenceRow>();

const inviteEvidenceOf = (
  members: readonly IMemberEvidenceRow[],
  invites: readonly IInviteEvidenceRow[],
) => {
  const memberAt = new Map(members.map(row => [row.thread_id, row.at]));
  const inviteAt = new Map(invites.map(row => [row.thread_id, row.at]));
  const linkThreads = new Set(
    invites.filter(row => row.has_link === 1).map(row => row.thread_id),
  );
  const latest =
    [...new Set([...memberAt.keys(), ...inviteAt.keys()])]
      .map(thread => ({
        thread,
        at: Math.max(memberAt.get(thread) ?? 0, inviteAt.get(thread) ?? 0),
      }))
      .toSorted((left, right) => right.at - left.at)[0]?.thread ?? null;
  const linkReady =
    Boolean(latest) && !memberAt.has(latest!) && linkThreads.has(latest!);
  return { inviteThreadId: latest, linkReady };
};

const loadInviteEvidence = async (
  env: Env,
  workspaceId: string,
  userId: string,
) => {
  const [members, invites] = await Promise.all([
    loadMemberEvidence(env, workspaceId, userId),
    loadInviteEvidenceRows(env, workspaceId),
  ]);
  return inviteEvidenceOf(members.results, invites.results);
};

const pickProjectId = (
  threads: readonly IThreadFactRow[],
  projects: readonly { id: string }[],
) => {
  const projectIds = new Set(projects.map(row => row.id));
  const used = threads.find(
    row => row.project_id && projectIds.has(row.project_id),
  );
  if (used?.project_id) return used.project_id;
  return projects[0]?.id ?? null;
};

const completedFrom = (facts: {
  threadId: string | null;
  projectId: string | null;
  brand: boolean;
  inviteThreadId: string | null;
}) => {
  const completed = new Set<ISetupActionId>();
  if (facts.threadId) completed.add("thread");
  if (facts.projectId) completed.add("project");
  if (facts.brand) completed.add("brand");
  if (facts.inviteThreadId) completed.add("invite");
  return completed;
};

const loadFacts = async (
  env: Env,
  workspaceId: string,
  userId: string,
): Promise<ISetupFacts> => {
  const [threads, projects, brand, invite] = await Promise.all([
    loadEligibleThreads(env, workspaceId),
    loadProjectIds(env, workspaceId),
    env.DB.prepare(
      "SELECT 1 AS ok FROM workspace_style_guides WHERE workspace_id = ?",
    )
      .bind(workspaceId)
      .first<{ ok: number }>(),
    loadInviteEvidence(env, workspaceId, userId),
  ]);
  const base = {
    threadId: threads.results[0]?.id ?? null,
    projectId: pickProjectId(threads.results, projects.results),
    brand: Boolean(brand),
    inviteThreadId: invite.inviteThreadId,
  };
  return {
    ...base,
    linkReady: invite.linkReady,
    completed: completedFrom(base),
  };
};

const readPrefs = async (env: Env, workspaceId: string, userId: string) =>
  env.DB.prepare(
    "SELECT * FROM workspace_setup_preferences WHERE workspace_id = ? AND user_id = ?",
  )
    .bind(workspaceId, userId)
    .first<ISetupPrefsRow>();

const legacyHidden = async (
  env: Env,
  workspaceId: string,
  userId: string,
): Promise<boolean> => {
  const row = await env.DB.prepare(
    "SELECT status FROM onboarding_profiles WHERE workspace_id = ? AND user_id = ?",
  )
    .bind(workspaceId, userId)
    .first<{ status: string }>();
  return row?.status === "completed" || row?.status === "dismissed";
};

const resolvePreferences = async (
  env: Env,
  workspaceId: string,
  userId: string,
  row: ISetupPrefsRow | null,
): Promise<IPreferenceValues> => {
  if (row) {
    return {
      revision: row.revision,
      hidden: row.hidden === 1,
      collapsed: row.collapsed === 1,
      rawSkipped: parseSkipped(row.skipped_json),
    };
  }
  return {
    revision: 0,
    hidden: await legacyHidden(env, workspaceId, userId),
    collapsed: false,
    rawSkipped: [],
  };
};

const actionOf = (
  id: ISetupActionId,
  facts: ISetupFacts,
  skipped: Set<ISetupActionId>,
): ISetupAction => {
  const status = facts.completed.has(id)
    ? "completed"
    : skipped.has(id)
      ? "skipped"
      : "open";
  if (id === "thread") return { id, status, threadId: facts.threadId };
  if (id === "project") return { id, status, projectId: facts.projectId };
  if (id === "invite") {
    return {
      id,
      status,
      threadId: facts.inviteThreadId,
      linkReady: facts.linkReady,
    };
  }
  return { id, status };
};

const buildSummary = (
  facts: ISetupFacts,
  input: IPreferenceValues,
): IWorkspaceSetup => {
  const skipped = new Set(
    input.rawSkipped.filter(id => !facts.completed.has(id)),
  );
  const actions = ACTION_ORDER.map(id => actionOf(id, facts, skipped));
  return {
    revision: input.revision,
    hidden: input.hidden,
    collapsed: input.collapsed,
    skipped: [...skipped],
    completed: facts.completed.size,
    total: ACTION_ORDER.length - skipped.size,
    actions,
  };
};

const cleanSkipped = async (
  env: Env,
  workspaceId: string,
  userId: string,
  row: ISetupPrefsRow | null,
  facts: ISetupFacts,
  prefs: IPreferenceValues,
) => {
  const cleaned = prefs.rawSkipped.filter(id => !facts.completed.has(id));
  if (!row || cleaned.length === prefs.rawSkipped.length) {
    return { ...prefs, rawSkipped: cleaned };
  }
  const revision = row.revision + 1;
  const saved = await env.DB.prepare(
    `UPDATE workspace_setup_preferences
     SET skipped_json = ?, revision = ?, updated_at = ?
     WHERE workspace_id = ? AND user_id = ? AND revision = ?`,
  )
    .bind(
      JSON.stringify(cleaned),
      revision,
      Date.now(),
      workspaceId,
      userId,
      row.revision,
    )
    .run();
  return {
    ...prefs,
    revision: saved.meta.changes ? revision : prefs.revision,
    rawSkipped: cleaned,
  };
};

export const loadWorkspaceSetup = async (
  env: Env,
  workspaceId: string,
  userId: string,
): Promise<IWorkspaceSetup> => {
  const [facts, row] = await Promise.all([
    loadFacts(env, workspaceId, userId),
    readPrefs(env, workspaceId, userId),
  ]);
  const prefs = await resolvePreferences(env, workspaceId, userId, row);
  const cleaned = await cleanSkipped(
    env,
    workspaceId,
    userId,
    row,
    facts,
    prefs,
  );
  return buildSummary(facts, cleaned);
};

const nextSkipped = (
  prefs: IPreferenceValues,
  facts: ISetupFacts,
  body: ISetupPreferencesPatch,
) => {
  const skipped = new Set(prefs.rawSkipped);
  if (body.skip && !facts.completed.has(body.skip)) skipped.add(body.skip);
  if (body.restore) skipped.delete(body.restore);
  return [...skipped].filter(id => !facts.completed.has(id));
};

const insertInitialPrefs = async (
  env: Env,
  workspaceId: string,
  userId: string,
  input: IPreferenceValues,
) => {
  const now = Date.now();
  const saved = await env.DB.prepare(
    `INSERT INTO workspace_setup_preferences
      (workspace_id, user_id, hidden, collapsed, skipped_json, revision, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(workspace_id, user_id) DO NOTHING`,
  )
    .bind(
      workspaceId,
      userId,
      input.hidden ? 1 : 0,
      input.collapsed ? 1 : 0,
      JSON.stringify(input.rawSkipped),
      now,
      now,
    )
    .run();
  return Boolean(saved.meta.changes);
};

const updateVisibilityPrefs = async (
  env: Env,
  workspaceId: string,
  userId: string,
  body: ISetupPreferencesPatch,
  now: number,
) => {
  const fields: string[] = [];
  const values: Array<string | number> = [];
  if (body.hidden !== undefined) {
    fields.push("hidden = ?");
    values.push(body.hidden ? 1 : 0);
  }
  if (body.collapsed !== undefined) {
    fields.push("collapsed = ?");
    values.push(body.collapsed ? 1 : 0);
  }
  if (fields.length === 0) return;
  await env.DB.prepare(
    `UPDATE workspace_setup_preferences
     SET ${fields.join(", ")}, revision = revision + 1, updated_at = ?
     WHERE workspace_id = ? AND user_id = ?`,
  )
    .bind(...values, now, workspaceId, userId)
    .run();
};

const updateSkippedPrefs = async (
  env: Env,
  workspaceId: string,
  userId: string,
  body: ISetupPreferencesPatch,
  facts: ISetupFacts,
  now: number,
) => {
  if (body.skip && !facts.completed.has(body.skip)) {
    await env.DB.prepare(
      `UPDATE workspace_setup_preferences
       SET skipped_json = CASE
         WHEN EXISTS (
           SELECT 1 FROM json_each(skipped_json) WHERE value = ?
         ) THEN skipped_json
         ELSE json_insert(skipped_json, '$[#]', ?)
       END,
       revision = revision + 1, updated_at = ?
       WHERE workspace_id = ? AND user_id = ?`,
    )
      .bind(body.skip, body.skip, now, workspaceId, userId)
      .run();
  }
  if (body.restore) {
    await env.DB.prepare(
      `UPDATE workspace_setup_preferences
       SET skipped_json = COALESCE((
         SELECT json_group_array(value)
         FROM json_each(skipped_json)
         WHERE value != ?
       ), '[]'),
       revision = revision + 1, updated_at = ?
       WHERE workspace_id = ? AND user_id = ?`,
    )
      .bind(body.restore, now, workspaceId, userId)
      .run();
  }
};

const savedPrefsOf = (row: ISetupPrefsRow): IPreferenceValues => ({
  revision: row.revision,
  hidden: row.hidden === 1,
  collapsed: row.collapsed === 1,
  rawSkipped: parseSkipped(row.skipped_json),
});

export const saveWorkspaceSetup = async (
  env: Env,
  workspaceId: string,
  userId: string,
  body: ISetupPreferencesPatch,
): Promise<IWorkspaceSetup> => {
  if (body.skip && body.skip === body.restore) {
    throw new Error("Cannot skip and restore the same action");
  }
  const [facts, row] = await Promise.all([
    loadFacts(env, workspaceId, userId),
    readPrefs(env, workspaceId, userId),
  ]);
  const prefs = await resolvePreferences(env, workspaceId, userId, row);
  if (!row) {
    const initial: IPreferenceValues = {
      revision: 1,
      hidden: body.hidden ?? prefs.hidden,
      collapsed: body.collapsed ?? prefs.collapsed,
      rawSkipped: nextSkipped(prefs, facts, body),
    };
    if (await insertInitialPrefs(env, workspaceId, userId, initial)) {
      return buildSummary(facts, initial);
    }
  }
  const now = Date.now();
  await updateVisibilityPrefs(env, workspaceId, userId, body, now);
  await updateSkippedPrefs(env, workspaceId, userId, body, facts, now);
  const saved = await readPrefs(env, workspaceId, userId);
  if (!saved) throw new Error("Could not save setup preferences");
  return buildSummary(facts, savedPrefsOf(saved));
};
