import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { it } from "vitest";
import { app } from "../src/app";
import { hashToken } from "../src/auth/session";
import type {
  IThreadStyleGuideResponse,
  IWorkspaceStyleGuideResponse,
} from "../src/contracts/style-guides";

type IWorkspaceBody = IWorkspaceStyleGuideResponse & {
  error?: string;
};
type IThreadBody = IThreadStyleGuideResponse & { error?: string };

const readWorkspace = async (response: Response) =>
  (await response.json()) as IWorkspaceBody;
const readThread = async (response: Response) =>
  (await response.json()) as IThreadBody;
const threadPath = (id: string) => `/api/shell/threads/${id}/style-guide`;
const workspacePath = "/api/shell/workspaces/w/style-guide";

const seed = (db: DatabaseSync) => {
  db.exec(`
    INSERT INTO accounts(id,principal_user_id,name,created_at)
      VALUES ('a','owner','A',0);
    INSERT INTO workspaces VALUES ('w','a','W','w',0), ('x','a','X','x',0);
    INSERT INTO projects VALUES ('p1','w','Launch',0);
    INSERT INTO threads(id,workspace_id,project_id,title,created_by,created_at)
      VALUES
        ('t1','w',NULL,'General','owner',0),
        ('t2','w','p1','Launch','owner',0),
        ('t3','w',NULL,'Private','owner',0),
        ('t4','x',NULL,'Other','owner',0);
    INSERT INTO thread_members(thread_id,user_id,created_at)
      VALUES ('t1','guest',0), ('t2','guest',0);
  `);
};

const createDb = async () => {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "0001_init",
    "0009_project_style_guides",
    "0019_onboarding",
  ]) {
    db.exec(
      readFileSync(
        new URL(`../migrations/${file}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  for (const user of ["owner", "guest"]) {
    db.prepare("INSERT INTO users(id,email,created_at) VALUES (?,?,0)").run(
      user,
      `${user}@example.com`,
    );
    db.prepare("INSERT INTO sessions VALUES (?,?,?,0)").run(
      await hashToken(user),
      user,
      Date.now() + 60_000,
    );
  }
  seed(db);
  return db;
};

const fixture = async () => {
  const db = await createDb();
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: SQLInputValue[]) => ({
        first: () => db.prepare(sql).get(...args) ?? null,
        all: () => ({ results: db.prepare(sql).all(...args) }),
        run: () => ({ meta: db.prepare(sql).run(...args) }),
      }),
    }),
  };
  const request = (
    user: string,
    method: string,
    path: string,
    body?: unknown,
  ) =>
    app.request(
      path,
      {
        method,
        headers: {
          cookie: `shell_session=${user}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      { DB } as never,
    );
  return { db, request };
};

it("limits company style guide management to the workspace principal", async () => {
  const { db, request } = await fixture();
  try {
    assert.equal((await request("unknown", "GET", workspacePath)).status, 401);
    assert.equal((await request("guest", "GET", workspacePath)).status, 403);
    assert.equal(
      (await request("guest", "PUT", workspacePath, { content: "x" })).status,
      403,
    );
    assert.equal((await request("guest", "DELETE", workspacePath)).status, 403);
    assert.equal(
      (await request("owner", "GET", "/api/shell/workspaces/nope/style-guide"))
        .status,
      404,
    );
    const initial = await request("owner", "GET", workspacePath);
    assert.equal(initial.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await readWorkspace(initial), {
      styleGuide: null,
      overrides: [],
    });
    assert.equal(
      (await request("owner", "PUT", workspacePath, { content: "   " })).status,
      400,
    );
  } finally {
    db.close();
  }
});

it("creates and updates company guides", async () => {
  const { db, request } = await fixture();
  try {
    const created = await request("owner", "PUT", workspacePath, {
      name: "Brand.md",
      content: "## Voice\n- Plain",
    });
    assert.equal(created.status, 200);
    const createdBody = await readWorkspace(created);
    assert.equal(createdBody.styleGuide?.revision, 1);
    assert.equal(createdBody.styleGuide?.name, "Brand.md");
    const updated = await request("owner", "PUT", workspacePath, {
      name: "Brand.md",
      content: "## Voice\n- Direct",
      revision: 1,
    });
    assert.equal((await readWorkspace(updated)).styleGuide?.revision, 2);
  } finally {
    db.close();
  }
});

it("rejects stale revisions and audits without guide text", async () => {
  const { db, request } = await fixture();
  try {
    await request("owner", "PUT", workspacePath, {
      name: "Brand.md",
      content: "## Voice\n- Plain",
    });
    const stale = await request("owner", "PUT", workspacePath, {
      content: "new",
      revision: 9,
    });
    assert.equal(stale.status, 409);
    assert.equal((await readWorkspace(stale)).styleGuide?.revision, 1);
    await request("owner", "PUT", workspacePath, { content: "third" });
    const cleared = await request("owner", "DELETE", workspacePath);
    assert.deepEqual(await readWorkspace(cleared), {
      styleGuide: null,
      overrides: [],
    });
    const audits = db
      .prepare(
        "SELECT kind, data_json FROM audit_events WHERE kind LIKE 'workspace.style_guide%'",
      )
      .all() as Array<{ kind: string; data_json: string }>;
    assert.equal(
      audits.some(row => row.kind === "workspace.style_guide_updated"),
      true,
    );
    assert.equal(
      audits.some(row => row.kind === "workspace.style_guide_cleared"),
      true,
    );
    for (const row of audits) {
      assert.equal(row.data_json.includes("Direct"), false);
      assert.equal(row.data_json.includes("third"), false);
    }
  } finally {
    db.close();
  }
});

it("exposes inherited company guidance only to thread members", async () => {
  const { db, request } = await fixture();
  try {
    await request("owner", "PUT", workspacePath, {
      name: "Company.md",
      content: "## Voice\n- Company",
    });
    const inherited = await readThread(
      await request("guest", "GET", threadPath("t1")),
    );
    assert.equal(inherited.source, "workspace");
    assert.equal(inherited.guide?.name, "Company.md");
    assert.equal(inherited.guide?.content, "## Voice\n- Company");
    assert.equal(inherited.guide?.projectId, null);
    assert.equal((await request("guest", "GET", threadPath("t3"))).status, 403);
    assert.equal((await request("guest", "GET", threadPath("t4"))).status, 403);
    const projectPath = "/api/shell/workspaces/w/projects/p1/style-guide";
    assert.equal(
      (await request("guest", "PUT", projectPath, { content: "# No" })).status,
      403,
    );
  } finally {
    db.close();
  }
});

it("resolves project overrides over company guidance and restores inheritance", async () => {
  const { db, request } = await fixture();
  try {
    await request("owner", "PUT", workspacePath, {
      name: "Company.md",
      content: "## Voice\n- Company",
    });
    const projectPath = "/api/shell/workspaces/w/projects/p1/style-guide";
    assert.equal(
      (
        await request("owner", "PUT", projectPath, {
          name: "DESIGN.md",
          content: "## Color\n- Project",
        })
      ).status,
      200,
    );
    const projectThread = await readThread(
      await request("guest", "GET", threadPath("t2")),
    );
    assert.equal(projectThread.source, "project");
    assert.equal(projectThread.guide?.projectId, "p1");
    assert.match(projectThread.guide?.content ?? "", /Project/);
    const company = await readWorkspace(
      await request("owner", "GET", workspacePath),
    );
    assert.equal(company.overrides.length, 1);
    assert.equal(company.overrides[0]?.projectName, "Launch");
    assert.equal((await request("owner", "DELETE", projectPath)).status, 200);
    const inherited = await readThread(
      await request("guest", "GET", threadPath("t2")),
    );
    assert.equal(inherited.source, "workspace");
    await request("owner", "DELETE", workspacePath);
    const none = await readThread(
      await request("guest", "GET", threadPath("t1")),
    );
    assert.equal(none.source, "none");
    assert.equal(none.guide, null);
  } finally {
    db.close();
  }
});
