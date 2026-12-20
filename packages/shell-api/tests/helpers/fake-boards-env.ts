import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { IBoardEvent, IBoardSnapshot } from "../../src/contracts";
import type { Env } from "../../src/env";
import type { IMcpActor } from "../../src/mcp/service/core";

type IBindValue = string | number | bigint | null | Uint8Array;

const normalizeRow = (raw: unknown) => {
  if (!raw || typeof raw !== "object") return raw;
  const row: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    row[key] = typeof value === "bigint" ? Number(value) : value;
  }
  return row;
};

const paramsOf = (params: unknown[]): IBindValue[] =>
  params.map(value => {
    if (value === undefined) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    return value as IBindValue;
  });

class FakeStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new FakeStatement(this.db, this.sql, params);
  }

  runSync() {
    const result = this.db.prepare(this.sql).run(...paramsOf(this.params));
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
      },
    };
  }

  async first<T>() {
    const rows = this.db.prepare(this.sql).all(...paramsOf(this.params));
    const row = rows[0];
    return (row ? normalizeRow(row) : null) as T | null;
  }

  async all<T>() {
    const rows = this.db.prepare(this.sql).all(...paramsOf(this.params));
    return {
      results: rows.map(normalizeRow) as T[],
      success: true,
      meta: {},
    } as never;
  }

  async run() {
    return this.runSync() as never;
  }
}

export class FakeD1 {
  readonly db = new DatabaseSync(":memory:");

  exec(sql: string) {
    this.db.exec(sql);
  }

  prepare(sql: string) {
    return new FakeStatement(this.db, sql) as unknown as D1PreparedStatement;
  }

  async batch(statements: D1PreparedStatement[]) {
    this.db.exec("BEGIN");
    try {
      const results = statements.map(statement =>
        (statement as unknown as FakeStatement).runSync(),
      );
      this.db.exec("COMMIT");
      return results as unknown as D1Result[];
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

const BASE_SCHEMA = `
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
  picture TEXT, created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT 'free',
  principal_user_id TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE threads (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, project_id TEXT,
  kind TEXT NOT NULL DEFAULT 'thread', title TEXT NOT NULL,
  read_only INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL,
  last_message_at INTEGER, last_summary TEXT, last_author_name TEXT,
  plan_mode INTEGER NOT NULL DEFAULT 0, agent_status TEXT, model_id TEXT,
  thinking_level TEXT, archived_at INTEGER, created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE thread_members (
  thread_id TEXT NOT NULL, user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member', created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (thread_id, user_id)
);
CREATE TABLE resources (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, kind TEXT NOT NULL,
  name TEXT NOT NULL, config_json TEXT NOT NULL DEFAULT '{}',
  owner_user_id TEXT NOT NULL, created_at INTEGER NOT NULL, archived_at INTEGER
);
CREATE TABLE thread_resource_links (
  thread_id TEXT NOT NULL, resource_id TEXT NOT NULL,
  access_json TEXT NOT NULL DEFAULT '{}', added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL, PRIMARY KEY (thread_id, resource_id)
);
CREATE TABLE computers (
  id TEXT PRIMARY KEY, status TEXT, workspace_id TEXT, name TEXT
);
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY, account_id TEXT, workspace_id TEXT, thread_id TEXT,
  actor_user_id TEXT NOT NULL, kind TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
`;

const seedBase = (db: DatabaseSync) => {
  db.exec(`
    INSERT INTO users VALUES
      ('u-principal','alex@example.com','Alex',NULL,1),
      ('u-member','sam@example.com','Sam',NULL,2),
      ('u-other','other@example.com','Other',NULL,3);
    INSERT INTO accounts VALUES ('acc-1','Acme','free','u-principal',1);
    INSERT INTO workspaces VALUES ('ws-1','acc-1','Workspace','ws-1',1);
    INSERT INTO threads
      (id, workspace_id, kind, title, read_only, created_by, created_at)
      VALUES
        ('t-1','ws-1','thread','Shared thread',0,'u-principal',1),
        ('t-ro','ws-1','thread','Read-only thread',1,'u-principal',2),
        ('t-cos','ws-1','cos','CoS',0,'u-principal',3),
        ('t-other','ws-1','thread','Other thread',0,'u-principal',4);
    INSERT INTO thread_members VALUES
      ('t-1','u-member','member',1),
      ('t-ro','u-member','member',2),
      ('t-other','u-other','member',3);
  `);
};

const json = (value: unknown, status = 200) => Response.json(value, { status });

type IFakeVersion = {
  id: string;
  createdAt: number;
  label: string | null;
  size: number;
  author: { name?: string | null; email: string } | null;
  snapshot: IBoardSnapshot | null;
};

type IBoardState = {
  snapshot: IBoardSnapshot | null;
  rev: number;
  updatedAt: number;
  versions: IFakeVersion[];
};

const versionAuthor = (request: Request) => {
  const email = request.headers.get("x-shell-user-email");
  if (!email) return null;
  return { name: request.headers.get("x-shell-user-name"), email };
};

const pushFakeVersion = (
  state: IBoardState,
  request: Request,
  label: string | null,
) => {
  const snapshot = state.snapshot;
  if (!snapshot) return;
  state.versions.unshift({
    id: `ver-${crypto.randomUUID()}`,
    createdAt: Date.now(),
    label,
    size: JSON.stringify(snapshot).length,
    author: versionAuthor(request),
    snapshot,
  });
};

const handleVersionsCollection = (state: IBoardState, request: Request) => {
  if (request.method === "GET") {
    const versions = state.versions.map(
      ({ snapshot: _snapshot, ...version }) => version,
    );
    return json({ versions });
  }
  if (request.method !== "POST") return null;
  if (!state.snapshot) return json({ error: "Snapshot unavailable" }, 404);
  pushFakeVersion(state, request, "Manual snapshot");
  return json({ ok: true }, 201);
};

const handleVersionRestore = async (
  state: IBoardState,
  request: Request,
  path: string,
) => {
  if (request.method !== "POST") return null;
  const versionId = decodeURIComponent(
    path.slice("/versions/".length, -"/restore".length),
  );
  const version = state.versions.find(item => item.id === versionId);
  if (!version?.snapshot) return json({ error: "Version not found" }, 404);
  pushFakeVersion(state, request, "Before restore");
  state.snapshot = version.snapshot;
  state.rev += 1;
  state.updatedAt = Date.now();
  return json({ rev: state.rev, updatedAt: state.updatedAt });
};

const handleBoardVersions = async (
  state: IBoardState,
  request: Request,
  path: string,
) => {
  if (path === "/versions") return handleVersionsCollection(state, request);
  if (!path.startsWith("/versions/") || !path.endsWith("/restore")) return null;
  return handleVersionRestore(state, request, path);
};

export const createFakeNamespace = (
  handler: (name: string, request: Request) => Promise<Response>,
) =>
  ({
    idFromName: (name: string) => name,
    get: (name: string) => ({
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request =
          input instanceof Request ? input : new Request(input, init);
        return handler(name, request);
      },
    }),
  }) as unknown as DurableObjectNamespace;

const handleBoardSnapshot = async (
  state: IBoardState,
  request: Request,
  path: string,
) => {
  if (path !== "/snapshot") return null;
  if (request.method === "GET") {
    return json({
      snapshot: state.snapshot,
      rev: state.rev,
      updatedAt: state.updatedAt,
    });
  }
  if (request.method !== "PUT") return null;
  const ifMatch = request.headers.get("if-match");
  if (ifMatch !== null && Number(ifMatch) !== state.rev) {
    return json({ error: "Conflict (409)" }, 409);
  }
  state.snapshot = (await request.json()) as IBoardSnapshot;
  state.rev += 1;
  state.updatedAt = Date.now();
  pushFakeVersion(state, request, null);
  return json({ rev: state.rev, updatedAt: state.updatedAt });
};

const handleBoardEvent = async (
  boardId: string,
  events: Map<string, IBoardEvent[]>,
  request: Request,
  path: string,
) => {
  if (path !== "/event" || request.method !== "POST") return null;
  const event = (await request.json()) as IBoardEvent;
  const list = events.get(boardId) ?? [];
  list.push(event);
  events.set(boardId, list);
  return json({ ok: true });
};

const boardHandler =
  (states: Map<string, IBoardState>, events: Map<string, IBoardEvent[]>) =>
  async (name: string, request: Request) => {
    const boardId = name.replace(/^board:/, "");
    const path = new URL(request.url).pathname;
    const state = states.get(boardId) ?? {
      snapshot: null,
      rev: 0,
      updatedAt: 0,
      versions: [],
    };
    states.set(boardId, state);
    const versionsResponse = await handleBoardVersions(state, request, path);
    if (versionsResponse) return versionsResponse;
    const snapshotResponse = await handleBoardSnapshot(state, request, path);
    if (snapshotResponse) return snapshotResponse;
    const eventResponse = await handleBoardEvent(
      boardId,
      events,
      request,
      path,
    );
    if (eventResponse) return eventResponse;
    return json({ error: "Not found" }, 404);
  };

export class FakeBucket {
  readonly objects = new Map<
    string,
    { body: Uint8Array; contentType: string }
  >();

  async put(
    key: string,
    value: ReadableStream | ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ) {
    const bytes =
      value instanceof Uint8Array
        ? value
        : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new Uint8Array(await new Response(value).arrayBuffer());
    this.objects.set(key, {
      body: bytes,
      contentType: options?.httpMetadata?.contentType ?? "",
    });
    return {} as never;
  }

  async get(key: string) {
    const entry = this.objects.get(key);
    if (!entry) return null;
    return {
      body: entry.body,
      httpMetadata: { contentType: entry.contentType },
      httpEtag: '"etag"',
      writeHttpMetadata: (headers: Headers) => {
        headers.set("content-type", entry.contentType);
      },
    } as unknown as R2ObjectBody;
  }

  async delete(key: string) {
    this.objects.delete(key);
  }
}

export type IFakeThreadRequest = {
  threadId: string;
  path: string;
  body: Record<string, unknown> | null;
  headers: Headers;
};

const actorOf = (id: string, email: string, name: string): IMcpActor => ({
  id,
  email,
  name,
  picture: null,
});

const createFakeStorage = () => {
  const db = new FakeD1();
  db.exec(BASE_SCHEMA);
  seedBase(db.db);
  db.exec(
    readFileSync(
      new URL("../../migrations/0023_boards.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("../../migrations/0024_board_comment_reads.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("../../migrations/0025_board_shares.sql", import.meta.url),
      "utf8",
    ),
  );
  return {
    db,
    states: new Map<string, IBoardState>(),
    boardEvents: new Map<string, IBoardEvent[]>(),
    threadRequests: [] as IFakeThreadRequest[],
    workspaceEvents: [] as unknown[],
    bucket: new FakeBucket(),
  };
};

const createThreadNamespace = (requests: IFakeThreadRequest[]) =>
  createFakeNamespace(async (name, request) => {
    const threadId = name.replace(/^thread:/, "");
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    requests.push({
      threadId,
      path: new URL(request.url).pathname,
      body: body as Record<string, unknown> | null,
      headers: new Headers(request.headers),
    });
    return json({ ok: true, runId: "run-1", replyCommentId: "reply-1" });
  });

const createWorkspaceNamespace = (events: unknown[]) =>
  createFakeNamespace(async (_name, request) => {
    events.push(await request.json().catch(() => null));
    return json({ ok: true });
  });

export const createFakeBoardsEnv = () => {
  const storage = createFakeStorage();
  const env = {
    DB: storage.db as unknown as D1Database,
    BUCKET: storage.bucket as unknown as R2Bucket,
    BOARDS: createFakeNamespace(
      boardHandler(storage.states, storage.boardEvents),
    ),
    THREAD: createThreadNamespace(storage.threadRequests),
    WORKSPACE: createWorkspaceNamespace(storage.workspaceEvents),
    ENVIRONMENT: "test",
    AUTH_ORIGIN: "http://localhost:5175",
  } as unknown as Env;
  return {
    env,
    ...storage,
    principal: actorOf("u-principal", "alex@example.com", "Alex"),
    member: actorOf("u-member", "sam@example.com", "Sam"),
    outsider: actorOf("u-other", "other@example.com", "Other"),
    workspaceId: "ws-1",
    threadId: "t-1",
    readOnlyThreadId: "t-ro",
    cosThreadId: "t-cos",
  };
};
