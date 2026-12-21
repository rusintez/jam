import { Hono, type Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { buildMicrosoftAuthUrl } from "@uikit/connect";
import type { AppEnv, Env } from "../env";
import { safeNext } from "../auth/oauth";
import { getWorkspaceAccess } from "../db/workspaces";
import { ShellServiceError } from "../mcp/service/core";
import {
  CONNECT_COOKIE_PATH,
  CONNECT_STATE_SECONDS,
  MICROSOFT_CONNECT_STATE_COOKIE,
  microsoftConnectConfig,
} from "../connect/config";
import {
  completeMicrosoftConnect,
  disconnectMicrosoftConnect,
  getMicrosoftConnectStatusForWorkspace,
} from "../connect/microsoft-service";

const microsoftConnect = new Hono<AppEnv>();

type IStoredState = {
  state: string;
  userId: string;
  accountId: string;
  workspaceId: string;
  next: string | null;
};

const isProd = (env: Env) => env.ENVIRONMENT === "production";

const redirectWith = (
  next: string | null | undefined,
  key: string,
  value: string,
) => {
  const target = safeNext(next) ?? "/";
  const separator = target.includes("?") ? "&" : "?";
  return `${target}${separator}${key}=${encodeURIComponent(value)}`;
};

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    const status =
      error.status === 401 ||
      error.status === 403 ||
      error.status === 404 ||
      error.status === 409
        ? error.status
        : 400;
    return c.json({ error: error.message }, status);
  }
  if (error instanceof Error) return c.json({ error: error.message }, 400);
  throw error;
};

const parseState = (raw: string): IStoredState | null => {
  try {
    const parsed = JSON.parse(raw) as Partial<IStoredState>;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.accountId !== "string" ||
      typeof parsed.workspaceId !== "string"
    ) {
      return null;
    }
    return {
      state: parsed.state,
      userId: parsed.userId,
      accountId: parsed.accountId,
      workspaceId: parsed.workspaceId,
      next: safeNext(parsed.next),
    };
  } catch {
    return null;
  }
};

microsoftConnect.get("/microsoft/start", async c => {
  const workspaceId = c.req.query("workspaceId") ?? "";
  const next =
    safeNext(c.req.query("next")) ??
    `/w/${encodeURIComponent(workspaceId)}/library?category=connectors`;
  const config = microsoftConnectConfig(c.env);
  if (!config || !c.env.SESSION_SECRET) {
    return c.redirect(
      redirectWith(next, "microsoft_connect_error", "unconfigured"),
    );
  }
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || access.role !== "principal") {
    return c.redirect(
      redirectWith(next, "microsoft_connect_error", "forbidden"),
    );
  }
  const state = crypto.randomUUID();
  const payload: IStoredState = {
    state,
    userId: c.get("userId"),
    accountId: access.workspace.account_id,
    workspaceId,
    next,
  };
  await setSignedCookie(
    c,
    MICROSOFT_CONNECT_STATE_COOKIE,
    JSON.stringify(payload),
    c.env.SESSION_SECRET,
    {
      path: CONNECT_COOKIE_PATH,
      httpOnly: true,
      secure: isProd(c.env),
      sameSite: "Lax",
      maxAge: CONNECT_STATE_SECONDS,
    },
  );
  c.header("cache-control", "no-store");
  return c.redirect(buildMicrosoftAuthUrl(config, { state }));
});

const readStoredState = async (c: Context<AppEnv>) => {
  if (!c.env.SESSION_SECRET) return null;
  const raw = await getSignedCookie(
    c,
    c.env.SESSION_SECRET,
    MICROSOFT_CONNECT_STATE_COOKIE,
  );
  deleteCookie(c, MICROSOFT_CONNECT_STATE_COOKIE, {
    path: CONNECT_COOKIE_PATH,
  });
  return raw ? parseState(raw) : null;
};

const stateMatches = (
  stored: IStoredState,
  state: string | undefined,
  userId: string,
) => Boolean(state && stored.state === state && stored.userId === userId);

const authorizedState = async (c: Context<AppEnv>) => {
  const stored = await readStoredState(c);
  if (!stored) return null;
  if (!stateMatches(stored, c.req.query("state"), c.get("userId"))) {
    return null;
  }
  const access = await getWorkspaceAccess(
    c.env.DB,
    stored.userId,
    stored.workspaceId,
  );
  if (!access || access.role !== "principal") return null;
  if (access.workspace.account_id !== stored.accountId) return null;
  return stored;
};

microsoftConnect.get("/microsoft/callback", async c => {
  c.header("cache-control", "no-store");
  const stored = await authorizedState(c);
  if (!stored) return c.redirect("/?microsoft_connect_error=oauth_state");
  const next = stored.next ?? "/";
  const providerError = c.req.query("error");
  if (providerError) {
    return c.redirect(
      redirectWith(next, "microsoft_connect_error", providerError),
    );
  }
  const code = c.req.query("code");
  if (!code) {
    return c.redirect(
      redirectWith(next, "microsoft_connect_error", "missing_code"),
    );
  }
  try {
    await completeMicrosoftConnect(c.env, {
      actor: c.get("user"),
      accountId: stored.accountId,
      workspaceId: stored.workspaceId,
      code,
    });
    return c.redirect(redirectWith(next, "connect", "microsoft_connected"));
  } catch (error) {
    console.error("microsoft connect callback failed", error);
    return c.redirect(
      redirectWith(next, "microsoft_connect_error", "oauth_failed"),
    );
  }
});

microsoftConnect.get("/microsoft/status", async c => {
  try {
    return c.json(
      await getMicrosoftConnectStatusForWorkspace(
        c.env,
        c.get("user"),
        c.req.query("workspaceId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

microsoftConnect.post("/microsoft/disconnect", async c => {
  const body = (await c.req.json().catch(() => ({}))) as {
    workspaceId?: string;
  };
  try {
    return c.json(
      await disconnectMicrosoftConnect(
        c.env,
        c.get("user"),
        body.workspaceId ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

export { microsoftConnect };
