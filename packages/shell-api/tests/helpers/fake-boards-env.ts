type IFakeVersion = {
  id: string;
  createdAt: number;
  label: string | null;
  size: number;
  author: { name?: string | null; email: string } | null;
  snapshot: IBoardSnapshot | null;
};

  versions: IFakeVersion[];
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

  pushFakeVersion(state, request, null);
      versions: [],
    const versionsResponse = await handleBoardVersions(state, request, path);
    if (versionsResponse) return versionsResponse;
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