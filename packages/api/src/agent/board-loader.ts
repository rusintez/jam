import { zBoardSnapshot, type IBoardSnapshot } from "@uikit/protocol";
import { parseAgentBoardContext } from "../board-sense";
import type { Env } from "../env";
import { buildBoardWire, storedBoardState } from "./board";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type IBoardLoaderHost = {
  env: Env;
  sql: () => SqlStorage;
  docId: () => string | null;
  boardSnapshot: () => IBoardSnapshot | null;
  setBoardSnapshot: (value: IBoardSnapshot | null) => void;
  boardRev: () => number;
  setBoardRev: (value: number) => void;
  boardWire: () => string;
  setBoardWire: (value: string) => void;
  boardSelected: () => string[];
  setBoardSelected: (value: string[]) => void;
  boardViewport: () => [number, number, number];
  setBoardViewport: (value: [number, number, number]) => void;
};

const loadDocBoard = async (host: IBoardLoaderHost) => {
  const docId = host.docId();
  if (!docId) return;
  try {
    const stub = host.env.DOCS.get(host.env.DOCS.idFromName(docId));
    const response = await stub.fetch("https://doc.internal/snapshot");
    if (!response.ok) {
      host.setBoardSnapshot(null);
      host.setBoardRev(0);
      return;
    }
    const data = (await response.json()) as {
      snapshot?: IBoardSnapshot | null;
      rev?: number;
    };
    const parsed = zBoardSnapshot.safeParse(data.snapshot);
    host.setBoardSnapshot(parsed.success ? parsed.data : null);
    host.setBoardRev(Math.max(0, Number(data.rev) || 0));
  } catch {
    host.setBoardSnapshot(null);
    host.setBoardRev(0);
  }
};

export const prepareBoardWire = async (
  host: IBoardLoaderHost,
  context: string,
) => {
  const parsed = parseAgentBoardContext(context);
  host.setBoardSelected(parsed.selected);
  host.setBoardViewport(parsed.viewport);
  await loadDocBoard(host);
  const wire = buildBoardWire(
    host.boardSnapshot(),
    host.boardRev(),
    storedBoardState(host.sql()),
    parsed,
  );
  host.setBoardWire(wire);
  return wire;
};

export const currentBoard = async (host: IBoardLoaderHost) => {
  if (!host.boardSnapshot()) await loadDocBoard(host);
  return host.boardSnapshot();
};

export const captureBoardBoundary = (
  host: IBoardLoaderHost,
  reason: string,
) => {
  const snapshot = host.boardSnapshot();
  if (!snapshot) return;
  const title = snapshot.doc.title || "untitled board";
  const ids = snapshot.doc.order.slice(0, 40).join(", ");
  const text = `Compaction boundary (${reason}): ${title}. Object IDs: ${ids}`;
  host
    .sql()
    .exec(
      "INSERT INTO agent_memory (id, text, tags, created_at) VALUES (?, ?, ?, ?)",
      crypto.randomUUID(),
      text.slice(0, 2_000),
      "compaction",
      Date.now(),
    );
};
