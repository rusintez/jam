import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { GOOGLE_REQUESTED_SCOPES } from "@uikit/connect";
import { zGoogleConnectStatus } from "../src/contracts";
import type { Env } from "../src/env";
import {
  googleConnectConfigured,
  googleConnectConfig,
} from "../src/connect/config";
import { renderGoogleConnectPrompt } from "../src/connect/prompt";
import { shellConnectTools } from "../src/connect/tools";
import { approvalPolicyFor, isReadOnlyTool } from "../src/thread/approvals";
import { googleTools, microsoftTools } from "@uikit/connect";

const baseEnv = (overrides: Partial<Env> = {}) =>
  ({
    ENVIRONMENT: "development",
    AUTH_ORIGIN: "https://shell.example",
    SESSION_SECRET: "session-secret",
    GOOGLE_CONNECT_CLIENT_ID: "connect-id",
    GOOGLE_CONNECT_CLIENT_SECRET: "connect-secret",
    ...overrides,
  }) as Env;

const row = {
  account_id: "acc-1",
  connected_by_user_id: "u-1",
  provider_account_id: "g-1",
  google_email: "user@example.com",
  access_token_enc: "a.b",
  refresh_token_enc: "c.d",
  token_expires_at: 9999,
  scopes_json: JSON.stringify(GOOGLE_REQUESTED_SCOPES),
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

describe("google connect config", () => {
  it("uses its own OAuth client and callback path", () => {
    const config = googleConnectConfig(baseEnv());
    assert.deepEqual(config, {
      clientId: "connect-id",
      clientSecret: "connect-secret",
      redirectUri: "https://shell.example/api/shell/connect/google/callback",
    });
    assert.equal(googleConnectConfigured(baseEnv()), true);
  });

  it("does not fall back to the sign-in client", () => {
    const env = baseEnv({
      GOOGLE_CONNECT_CLIENT_ID: undefined,
      GOOGLE_CONNECT_CLIENT_SECRET: undefined,
      GOOGLE_CLIENT_ID: "login-id",
      GOOGLE_CLIENT_SECRET: "login-secret",
    });
    assert.equal(googleConnectConfig(env), null);
    assert.equal(googleConnectConfigured(env), false);
  });

  it("requires SESSION_SECRET to be considered configured", () => {
    const env = baseEnv({ SESSION_SECRET: undefined });
    assert.notEqual(googleConnectConfig(env), null);
    assert.equal(googleConnectConfigured(env), false);
  });
});

describe("google connect prompt", () => {
  it("reports a disconnected account", async () => {
    const prompt = await renderGoogleConnectPrompt(promptEnv(null), "thread-1");
    assert.match(prompt ?? "", /not connected/i);
    assert.match(prompt ?? "", /Library → Connectors/);
  });

  it("renders connected capabilities and limits", async () => {
    const prompt = await renderGoogleConnectPrompt(promptEnv(row), "thread-1");
    assert.match(prompt ?? "", /user@example\.com/);
    assert.match(prompt ?? "", /gmailLabels/);
    assert.match(prompt ?? "", /gmailSend/);
    assert.match(prompt ?? "", /Contacts unavailable/);
  });

  it("stays hidden when the connector is not configured", async () => {
    const prompt = await renderGoogleConnectPrompt(
      promptEnv(row, {
        GOOGLE_CONNECT_CLIENT_ID: undefined,
        GOOGLE_CONNECT_CLIENT_SECRET: undefined,
      }),
      "thread-1",
    );
    assert.equal(prompt, undefined);
  });
});

describe("google connect tools and approvals", () => {
  it("exposes every package tool as a shell tool", () => {
    assert.equal(
      shellConnectTools.length,
      googleTools.length + microsoftTools.length,
    );
    for (const tool of [...googleTools, ...microsoftTools]) {
      const shellTool = shellConnectTools.find(item => item.name === tool.name);
      assert.ok(shellTool, `missing shell tool ${tool.name}`);
      assert.equal(shellTool.replay, tool.replay);
    }
  });
});

describe("google connect approvals and contracts", () => {
  it("marks read-only tools and gates destructive deletes", () => {
    assert.equal(isReadOnlyTool("google_drive_list_files"), true);
    assert.equal(isReadOnlyTool("google_connection_status"), true);
    assert.equal(isReadOnlyTool("google_drive_delete_file"), false);
    assert.equal(
      approvalPolicyFor("google_drive_delete_file")?.risk,
      "destructive",
    );
    assert.equal(approvalPolicyFor("gmail_labels_delete")?.risk, "destructive");
    assert.equal(approvalPolicyFor("gmail_send_email")?.risk, "external");
    assert.equal(
      approvalPolicyFor("google_calendar_delete")?.risk,
      "destructive",
    );
    assert.equal(
      approvalPolicyFor("google_calendar_event_delete")?.risk,
      "destructive",
    );
  });

  it("matches the connect status contract", () => {
    const parsed = zGoogleConnectStatus.safeParse({
      configured: true,
      connected: true,
      googleEmail: "user@example.com",
      scopes: [...GOOGLE_REQUESTED_SCOPES],
      capabilities: {
        gmailLabels: true,
        gmailSend: true,
        calendarAppCreated: true,
        calendarPublicEvents: true,
        driveFile: true,
        docs: true,
        sheets: true,
        slides: true,
        meetSpaceSettings: true,
      },
      limitations: ["Contacts unavailable"],
      connectedAt: 1000,
      needsReconnect: false,
      lastError: null,
    });
    assert.equal(parsed.success, true);
  });
});
