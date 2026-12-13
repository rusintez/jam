import { zBoardSnapshot, type IBoardSnapshot } from "@uikit/protocol";
import { encodeBoardWire } from "@uikit/protocol/board-wire";
import type { IAgentBoardContext } from "../board-sense";

type SqlStorage = DurableObjectState["storage"]["sql"];

export const emptyBoard = (): IBoardSnapshot => ({
  doc: {
    version: 1,
    title: "Untitled board",
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
});

export const storedBoardState = (sql: SqlStorage) => {
  const row = sql
    .exec<{ rev: number; snapshot: string }>(
      "SELECT rev, snapshot FROM agent_board_state WHERE id = 1",
    )
    .toArray()[0];
  if (!row) return null;
  try {
    const parsed = zBoardSnapshot.safeParse(JSON.parse(row.snapshot));
    return parsed.success ? { rev: row.rev, snapshot: parsed.data } : null;
  } catch {
    return null;
  }
};

export const saveBoardState = (
  sql: SqlStorage,
  rev: number,
  snapshot: IBoardSnapshot | null,
) => {
  if (!snapshot) return;
  sql.exec(
    `INSERT INTO agent_board_state (id, rev, snapshot, updated_at)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       rev = excluded.rev,
       snapshot = excluded.snapshot,
       updated_at = excluded.updated_at`,
    rev,
    JSON.stringify(snapshot),
    Date.now(),
  );
};

export const buildBoardWire = (
  snapshot: IBoardSnapshot | null,
  rev: number,
  stored: ReturnType<typeof storedBoardState>,
  context: IAgentBoardContext,
) => {
  const previous = stored && stored.rev <= rev ? stored.snapshot : null;
  const wire = encodeBoardWire(snapshot ?? emptyBoard(), {
    rev,
    baseRev: stored?.rev,
    previous,
    selected: context.selected,
    viewport: context.viewport,
  });
  return JSON.stringify(wire);
};
