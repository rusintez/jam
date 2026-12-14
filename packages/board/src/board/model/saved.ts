import type { BoardDoc, BoardStateDoc, Point, SavedViewport } from "./types";
import { normalizeSavedColor } from "./objects";
import { normalizeConnectorColor } from "./colors";

export const STORAGE_KEY = "uikit-board-v1";

export function boundsOf(
  ids: string[],
  doc: BoardDoc,
  positions: Record<string, Point>,
) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const id of ids) {
    const position = positions[id];
    const size = doc.sizes[id];
    if (!position || !size) continue;
    left = Math.min(left, position.x);
    top = Math.min(top, position.y);
    right = Math.max(right, position.x + size.width);
    bottom = Math.max(bottom, position.y + size.height);
  }
  if (!Number.isFinite(left)) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

const SIDES = new Set(["n", "e", "s", "w"]);

const validateDoc = (doc: BoardDoc, positions: Record<string, Point>) => {
  if (!doc.objects || !doc.sizes || !Array.isArray(doc.order)) return false;
  for (const id of doc.order) {
    if (!doc.objects[id] || !doc.sizes[id] || !positions[id]) return false;
    normalizeSavedColor(doc.objects[id]);
  }
  return true;
};

const cleanWaypoints = (points: Point[] | undefined) =>
  Array.isArray(points)
    ? points
        .filter(
          point =>
            point && Number.isFinite(point.x) && Number.isFinite(point.y),
        )
        .map(point => ({ x: point.x, y: point.y }))
    : undefined;

const cleanConnector = (
  doc: BoardDoc,
  connector: BoardDoc["connectors"][number],
) => ({
  ...connector,
  color: normalizeConnectorColor(connector.color),
  waypoints: cleanWaypoints(connector.waypoints),
});

const cleanConnectors = (doc: BoardDoc) => {
  if (!Array.isArray(doc.connectors)) return [];
  return doc.connectors
    .filter(
      connector =>
        connector &&
        connector.from &&
        connector.to &&
        doc.objects[connector.from.objectId] &&
        doc.objects[connector.to.objectId] &&
        SIDES.has(connector.from.side) &&
        SIDES.has(connector.to.side),
    )
    .map(connector => cleanConnector(doc, connector));
};

export function loadSaved():
  | (BoardStateDoc & { viewport?: SavedViewport })
  | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      doc?: BoardDoc;
      positions?: Record<string, Point>;
      viewport?: SavedViewport;
    };
    const { doc, positions } = parsed;
    if (!doc || !positions || doc.version !== 1) return null;
    if (!validateDoc(doc, positions)) return null;
    doc.connectors = cleanConnectors(doc);
    return { doc, positions, viewport: parsed.viewport };
  } catch {
    return null;
  }
}

export function saveNow(
  doc: BoardDoc,
  positions: Record<string, Point>,
  viewport: SavedViewport,
) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ doc, positions, viewport }),
    );
  } catch {
    // Storage full or blocked; nothing useful to do in a prototype.
  }
}
