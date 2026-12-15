import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { Hono } from "hono";
import { roleFor, requireRole } from "../src/authz";
import { assetRoutes } from "../src/routes/assets";
import type { AppEnv, Env } from "../src/env";

const dbFor = (options: { memberRole?: string; shareRole?: string }) => ({
  prepare: (sql: string) => ({
    bind: () => ({
      first: async () => {
        if (sql.includes("FROM doc_members")) {
          return options.memberRole ? { role: options.memberRole } : null;
        }
        if (sql.includes("share_role")) {
          return options.shareRole ? { share_role: options.shareRole } : null;
        }
        return null;
      },
    }),
  }),
});

const envFor = (db: unknown, bucket: unknown = {}) =>
  ({ DB: db, BUCKET: bucket }) as unknown as Env;

const contextFor = (db: unknown) => ({
  env: envFor(db),
  get: () => "usr-1",
});

const imageForm = () => {
  const data = new FormData();
  data.append("file", new File(["png"], "a.png", { type: "image/png" }));
  return data;
};

describe("authorization roles", () => {
  it("resolves member roles before share roles", async () => {
    assert.equal(
      await roleFor(
        envFor(dbFor({ memberRole: "owner", shareRole: "viewer" })),
        "doc-1",
        "usr-1",
      ),
      "owner",
    );
    assert.equal(
      await roleFor(envFor(dbFor({ shareRole: "editor" })), "doc-1", "usr-1"),
      "editor",
    );
    assert.equal(
      await roleFor(envFor(dbFor({ shareRole: "viewer" })), "doc-1", "usr-1"),
      "viewer",
    );
    assert.equal(
      await roleFor(envFor(dbFor({ shareRole: "private" })), "doc-1", "usr-1"),
      null,
    );
  });

  it("throws 403 when role is missing or insufficient", async () => {
    assert.equal(
      await requireRole(contextFor(dbFor({ memberRole: "editor" })), "doc-1", [
        "owner",
        "editor",
      ]),
      "editor",
    );
    await assert.rejects(() =>
      requireRole(contextFor(dbFor({ shareRole: "viewer" })), "doc-1", [
        "editor",
      ]),
    );
    await assert.rejects(() =>
      requireRole(contextFor(dbFor({})), "doc-1", ["owner"]),
    );
  });
});

const makeApp = (user: string, env: Env) => {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("user", user);
    await next();
  });
  app.route("/", assetRoutes);
  return {
    request: (path: string, init?: RequestInit) => app.request(path, init, env),
  };
};

describe("asset upload authorization", () => {
  it("rejects unauthorized, non-image, and oversized uploads", async () => {
    const upload = vi.fn(async (..._args: unknown[]) => undefined);
    const bucket = { put: upload };
    const viewerEnv = envFor(dbFor({ shareRole: "viewer" }), bucket);
    const viewer = await makeApp("usr-viewer", viewerEnv).request(
      "/api/docs/doc-1/assets",
      { method: "POST", body: imageForm() },
    );
    assert.equal(viewer.status, 403);
    assert.equal(upload.mock.calls.length, 0);

    const editorEnv = envFor(dbFor({ shareRole: "editor" }), bucket);
    const editor = makeApp("usr-editor", editorEnv);
    const wrongType = new FormData();
    wrongType.append(
      "file",
      new File(["text"], "a.txt", { type: "text/plain" }),
    );
    assert.equal(
      (
        await editor.request("/api/docs/doc-1/assets", {
          method: "POST",
          body: wrongType,
        })
      ).status,
      400,
    );
    const tooLarge = new FormData();
    tooLarge.append(
      "file",
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.png", {
        type: "image/png",
      }),
    );
    assert.equal(
      (
        await editor.request("/api/docs/doc-1/assets", {
          method: "POST",
          body: tooLarge,
        })
      ).status,
      413,
    );
  });
});

describe("asset upload storage", () => {
  it("stores valid image uploads with document metadata", async () => {
    const upload = vi.fn(async (..._args: unknown[]) => undefined);
    const env = envFor(dbFor({ shareRole: "editor" }), { put: upload });
    const response = await makeApp("usr-editor", env).request(
      "/api/docs/doc-1/assets",
      { method: "POST", body: imageForm() },
    );
    assert.equal(response.status, 201);
    assert.match(upload.mock.calls[0]?.[0] as string, /^docs\/doc-1\//);
    const options = upload.mock.calls[0]?.[2] as {
      httpMetadata: { contentType: string };
      customMetadata: { uploadedBy: string };
    };
    assert.equal(options.httpMetadata.contentType, "image/png");
    assert.equal(options.customMetadata.uploadedBy, "usr-editor");
  });
});

describe("asset read security", () => {
  it("requires read roles and serves safe asset headers", async () => {
    const object = {
      body: new Uint8Array([1]),
      httpEtag: '"etag"',
      writeHttpMetadata: (headers: Headers) =>
        headers.set("content-type", "image/svg+xml"),
    };
    const env = envFor(dbFor({ shareRole: "viewer" }), {
      get: async () => object,
    });
    const allowed = await makeApp("usr-viewer", env).request(
      "/api/assets/doc-1/asset-1",
    );
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("x-content-type-options"), "nosniff");
    assert.equal(
      allowed.headers.get("content-security-policy"),
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    );
    assert.match(
      allowed.headers.get("cache-control") ?? "",
      /^private, max-age=/,
    );
    const denied = await makeApp("usr-other", envFor(dbFor({}))).request(
      "/api/assets/doc-1/asset-1",
    );
    assert.equal(denied.status, 403);
    const missing = await makeApp(
      "usr-viewer",
      envFor(dbFor({ shareRole: "viewer" }), { get: async () => null }),
    ).request("/api/assets/doc-1/missing");
    assert.equal(missing.status, 404);
  });
});
