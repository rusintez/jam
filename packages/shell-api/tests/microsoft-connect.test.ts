import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { MICROSOFT_REQUESTED_SCOPES, microsoftTools } from "@uikit/connect";
import { zMicrosoftConnectStatus } from "../src/contracts";
import type { Env } from "../src/env";
import {
  microsoftConnectConfig,
  microsoftConnectConfigured,
} from "../src/connect/config";
import { renderMicrosoftConnectPrompt } from "../src/connect/microsoft-prompt";
import { shellConnectTools } from "../src/connect/tools";
import { approvalPolicyFor, isReadOnlyTool } from "../src/thread/approvals";

const baseEnv = (overrides: Partial<Env> = {}) =>
  ({
    ENVIRONMENT: "development",
    AUTH_ORIGIN: "https://shell.example",
    SESSION_SECRET: "session-secret",
    MICROSOFT_CONNECT_CLIENT_ID: "ms-client-id",
    MICROSOFT_CONNECT_CLIENT_SECRET: "ms-client-secret",
    ...overrides,
  }) as Env;

const row = {
  account_id: "acc-1",
  connected_by_user_id: "u-1",
  provider_account_id: "ms-1",
  microsoft_email: "work@example.com",
  access_token_enc: "a.b",
  refresh_token_enc: "c.d",
  token_expires_at: 9999,
  scopes_json: JSON.stringify(MICROSOFT_REQUESTED_SCOPES),
  needs_reconnect: 0,
  last_error: null,
  created_at: 1000,
  updated_at: 1000,
};

const fakeDb = (connection: unknown) => ({
  prepare: (sql: string) => ({
    bind: () => ({
      first: async () =>
        sql.includes("FROM threads") ? { account_id: "acc-1" } : connection,
    }),
  }),
});

const promptEnv = (connection: unknown, overrides: Partial<Env> = {}) =>
  ({
    ...baseEnv(overrides),
    DB: fakeDb(connection),
  }) as unknown as Env;

describe("microsoft connect config", () => {
  it("uses its own OAuth client, tenant, and callback path", () => {
    const config = microsoftConnectConfig(baseEnv());
    assert.deepEqual(config, {
      clientId: "ms-client-id",
      clientSecret: "ms-client-secret",
      redirectUri: "https://shell.example/api/shell/connect/microsoft/callback",
      tenant: "common",
    });
    assert.equal(microsoftConnectConfigured(baseEnv()), true);
  });

  it("supports a configured tenant id", () => {
    const config = microsoftConnectConfig(
      baseEnv({ MICROSOFT_CONNECT_TENANT_ID: "contoso" }),
    );
    assert.equal(config?.tenant, "contoso");
  });

  it("does not fall back to Google or missing secrets", () => {
    const env = baseEnv({
      MICROSOFT_CONNECT_CLIENT_ID: undefined,
      MICROSOFT_CONNECT_CLIENT_SECRET: undefined,
      GOOGLE_CONNECT_CLIENT_ID: "google-id",
      GOOGLE_CONNECT_CLIENT_SECRET: "google-secret",
    });
    assert.equal(microsoftConnectConfig(env), null);
    assert.equal(microsoftConnectConfigured(env), false);
    const noSecret = baseEnv({ SESSION_SECRET: undefined });
    assert.notEqual(microsoftConnectConfig(noSecret), null);
    assert.equal(microsoftConnectConfigured(noSecret), false);
  });
});

describe("microsoft connect prompt", () => {
  it("reports a disconnected account", async () => {
    const prompt = await renderMicrosoftConnectPrompt(
      promptEnv(null),
      "thread-1",
    );
    assert.match(prompt ?? "", /not connected/i);
    assert.match(prompt ?? "", /Library → Connectors/);
  });

  it("renders connected capabilities and limits", async () => {
    const prompt = await renderMicrosoftConnectPrompt(
      promptEnv(row),
      "thread-1",
    );
    assert.match(prompt ?? "", /work@example\.com/);
    assert.match(prompt ?? "", /mailRead/);
    assert.match(prompt ?? "", /calendar/);
    assert.match(prompt ?? "", /Teams chat/);
  });

  it("stays hidden when the connector is not configured", async () => {
    const prompt = await renderMicrosoftConnectPrompt(
      promptEnv(row, {
        MICROSOFT_CONNECT_CLIENT_ID: undefined,
        MICROSOFT_CONNECT_CLIENT_SECRET: undefined,
      }),
      "thread-1",
    );
    assert.equal(prompt, undefined);
  });
});

describe("microsoft connect approvals and contracts", () => {
  it("exposes every Microsoft package tool as a shell tool", () => {
    for (const tool of microsoftTools) {
      const shellTool = shellConnectTools.find(item => item.name === tool.name);
      assert.ok(shellTool, `missing shell tool ${tool.name}`);
      assert.equal(shellTool.replay, tool.replay);
    }
  });

  it("marks read-only tools and gates sends and deletes", () => {
    assert.equal(isReadOnlyTool("microsoft_connection_status"), true);
    assert.equal(isReadOnlyTool("microsoft_mail_list"), true);
    assert.equal(isReadOnlyTool("microsoft_drive_read_file"), true);
    assert.equal(isReadOnlyTool("microsoft_mail_send"), false);
    assert.equal(approvalPolicyFor("microsoft_mail_send")?.risk, "external");
    assert.equal(approvalPolicyFor("microsoft_drafts_send")?.risk, "external");
    assert.equal(
      approvalPolicyFor("microsoft_drafts_delete")?.risk,
      "destructive",
    );
    assert.equal(
      approvalPolicyFor("microsoft_calendar_event_delete")?.risk,
      "destructive",
    );
    assert.equal(
      approvalPolicyFor("microsoft_drive_delete")?.risk,
      "destructive",
    );
  });
});

describe("microsoft connect status contract", () => {
  it("matches the Microsoft connect status contract", () => {
    const parsed = zMicrosoftConnectStatus.safeParse({
      configured: true,
      connected: true,
      microsoftEmail: "work@example.com",
      scopes: [...MICROSOFT_REQUESTED_SCOPES],
      capabilities: {
        mailRead: true,
        mailSend: true,
        mailDrafts: true,
        calendar: true,
        drive: true,
        docs: true,
      },
      limitations: ["Contacts unavailable"],
      connectedAt: 1000,
      needsReconnect: false,
      lastError: null,
    });
    assert.equal(parsed.success, true);
  });
});
