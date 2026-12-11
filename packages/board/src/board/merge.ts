import type { BoardDoc, BoardStateDoc, Point } from "./model";

type Entry = {
  object: BoardDoc["objects"][string] | undefined;
  size: BoardDoc["sizes"][string] | undefined;
  position: Point | undefined;
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const pick = <T>(base: T, local: T, remote: T) => {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  return local;
};

const entry = (doc: BoardStateDoc, id: string): Entry => ({
  object: doc.doc.objects[id],
  size: doc.doc.sizes[id],
  position: doc.positions[id],
});

const mergeEntry = (base: Entry, local: Entry, remote: Entry): Entry => ({
  object: pick(base.object, local.object, remote.object),
  size: pick(base.size, local.size, remote.size),
  position: pick(base.position, local.position, remote.position),
});

const idsOf = (doc: BoardStateDoc) =>
  new Set([
    ...doc.doc.order,
    ...Object.keys(doc.doc.objects),
    ...Object.keys(doc.doc.sizes),
    ...Object.keys(doc.positions),
  ]);

const mergeOrder = (
  base: string[],
  local: string[],
  remote: string[],
  keep: Set<string>,
) => {
  if (same(local, base)) return remote.filter(id => keep.has(id));
  if (same(remote, base)) return local.filter(id => keep.has(id));
  return [...new Set([...local, ...remote])].filter(id => keep.has(id));
};

export function mergeSnapshots(
  base: BoardStateDoc,
  local: BoardStateDoc,
  remote: BoardStateDoc,
): BoardStateDoc {
  const objects: BoardDoc["objects"] = {};
  const sizes: BoardDoc["sizes"] = {};
  const positions: Record<string, Point> = {};
  const ids = new Set([...idsOf(base), ...idsOf(local), ...idsOf(remote)]);
  for (const id of ids) {
    const merged = mergeEntry(
      entry(base, id),
      entry(local, id),
      entry(remote, id),
    );
    if (!merged.object || !merged.size || !merged.position) continue;
    objects[id] = merged.object;
    sizes[id] = merged.size;
    positions[id] = merged.position;
  }
  const keep = new Set(Object.keys(objects));
  return {
    doc: {
      version: 1,
      title: pick(base.doc.title, local.doc.title, remote.doc.title),
      objects,
      sizes,
      order: mergeOrder(
        base.doc.order,
        local.doc.order,
        remote.doc.order,
        keep,
      ),
      connectors: pick(
        base.doc.connectors,
        local.doc.connectors,
        remote.doc.connectors,
      ),
      groups: pick(base.doc.groups, local.doc.groups, remote.doc.groups),
    },
    positions,
  };
}
