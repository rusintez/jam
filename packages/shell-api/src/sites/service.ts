import type { ISite, ISiteInput, ISiteUpdateInput } from "../contracts";
import type { Env } from "../env";
import { writeAudit } from "../mcp/service/core";
import { ensureSandbox, execInSandbox } from "../sandboxes/client";
import { normalizeSiteSlug, siteHost, suggestedSiteSlug } from "./config";
import { ensureSitePortal } from "./portal";
import { SITE_PORTAL_PORT } from "./portal-script";
import {
  archiveSiteRow,
  getSiteById,
  insertSiteRow,
  slugTaken,
  updateSiteRow,
} from "./store";

type ISiteActor = {
  id: string;
  email?: string;
  name?: string;
  picture?: string | null;
};

export const siteAudit = async (
  env: Env,
  actor: ISiteActor,
  input: {
    workspaceId: string;
    threadId: string | null;
    kind: string;
    data: Record<string, unknown>;
  },
) => {
  const workspace = await env.DB.prepare(
    "SELECT account_id FROM workspaces WHERE id = ?",
  )
    .bind(input.workspaceId)
    .first<{ account_id: string }>();
  await writeAudit(
    env,
    {
      id: actor.id,
      email: actor.email ?? "",
      name: actor.name ?? "",
      picture: actor.picture ?? null,
    },
    {
      workspaceId: input.workspaceId,
      accountId: workspace?.account_id ?? null,
      threadId: input.threadId,
      kind: input.kind,
      data: input.data,
    },
  );
};

const portIsListening = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  port: number,
) => {
  const result = await execInSandbox(
    env,
    workspaceId,
    sandboxId,
    `ss -ltnH 2>/dev/null | awk '{print $4}' | grep -E '[:.]${port}$' | head -n 1`,
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  return result.exitCode === 0 && result.stdout.trim().length > 0;
};

const pickSlug = async (
  env: Env,
  preferred: string | undefined,
  title: string,
  port: number,
) => {
  if (preferred) {
    const slug = normalizeSiteSlug(preferred);
    if (await slugTaken(env, slug)) {
      throw new Error(`Site slug "${slug}" is already in use`);
    }
    return slug;
  }
  const base = normalizeSiteSlug(suggestedSiteSlug(title, port));
  for (let suffix = 0; suffix < 50; suffix += 1) {
    const candidate = suffix === 0 ? base : `${base}-${suffix + 1}`;
    if (!(await slugTaken(env, candidate))) return candidate;
  }
  throw new Error("Could not find an available site slug");
};

const displayTitle = (title: string | undefined, port: number) =>
  title?.trim() || `Site on port ${port}`;

export const createSite = async (
  env: Env,
  input: {
    workspaceId: string;
    projectId: string | null;
    threadId: string | null;
    sandboxId: string;
    body: ISiteInput;
    actor: ISiteActor;
  },
): Promise<ISite> => {
  const { sandboxId, workspaceId } = input;
  const port = input.body.port;
  if (port === SITE_PORTAL_PORT) {
    throw new Error("That port is reserved for the site proxy");
  }
  await ensureSandbox(env, workspaceId, sandboxId);
  if (!(await portIsListening(env, workspaceId, sandboxId, port))) {
    throw new Error(
      `Nothing is listening on port ${port} in the sandbox. Start the server first and bind 0.0.0.0 or 127.0.0.1.`,
    );
  }
  const title = displayTitle(input.body.title, port);
  const slug = await pickSlug(env, input.body.slug, title, port);
  await ensureSitePortal(env, { workspaceId, sandboxId });
  const now = Date.now();
  const row = await insertSiteRow(env, {
    id: `site-${crypto.randomUUID()}`,
    workspace_id: workspaceId,
    project_id: input.projectId,
    thread_id: input.threadId,
    sandbox_id: sandboxId,
    slug,
    port,
    title,
    created_by: input.actor.id,
    created_at: now,
    updated_at: now,
  });
  await siteAudit(env, input.actor, {
    workspaceId,
    threadId: input.threadId,
    kind: "site.created",
    data: { siteId: row.id, slug, port, host: siteHost(env, slug) },
  });
  const site = await getSiteById(env, row.id);
  return site!;
};

export const updateSite = async (
  env: Env,
  input: {
    site: {
      id: string;
      workspace_id: string;
      thread_id: string | null;
      slug: string;
      title: string;
    };
    body: ISiteUpdateInput;
    actor: ISiteActor;
  },
) => {
  const title = input.body.title?.trim() || input.site.title;
  const slug = input.body.slug
    ? normalizeSiteSlug(input.body.slug)
    : input.site.slug;
  if (slug !== input.site.slug && (await slugTaken(env, slug, input.site.id))) {
    throw new Error(`Site slug "${slug}" is already in use`);
  }
  await updateSiteRow(env, input.site.id, {
    title,
    slug,
    updatedAt: Date.now(),
  });
  await siteAudit(env, input.actor, {
    workspaceId: input.site.workspace_id,
    threadId: input.site.thread_id,
    kind: "site.updated",
    data: { siteId: input.site.id, title, slug },
  });
  return getSiteById(env, input.site.id);
};

export const archiveSite = async (
  env: Env,
  input: {
    site: {
      id: string;
      workspace_id: string;
      thread_id: string | null;
      slug: string;
      title: string;
    };
    actor: ISiteActor;
  },
) => {
  await archiveSiteRow(env, input.site.id);
  await siteAudit(env, input.actor, {
    workspaceId: input.site.workspace_id,
    threadId: input.site.thread_id,
    kind: "site.archived",
    data: { siteId: input.site.id, slug: input.site.slug },
  });
};
