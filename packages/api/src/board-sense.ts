import type { IBoardSnapshot } from "@uikit/protocol";

type BoardObject = IBoardSnapshot["doc"]["objects"][string];

export type IAgentBoardContext = {
  selected: string[];
  viewport: [number, number, number];
};

export type IBoardCodeMeta = {
  lang: string;
  lines: number;
  h: string;
};

const hash = (text: string) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16).padStart(8, "0");
};

export const boardCodeMeta = (object: BoardObject): IBoardCodeMeta | null => {
  if (!object.html || !/<pre><code/i.test(object.html)) return null;
  const lang = /language-([\w+#-]+)/i.exec(object.html)?.[1] ?? "plain";
  return {
    lang,
    lines: object.text ? object.text.split("\n").length : 0,
    h: hash(object.text),
  };
};

const readSelected = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string").slice(0, 100)
    : [];

const finite = (candidate: unknown): candidate is number =>
  typeof candidate === "number" && Number.isFinite(candidate);

const readViewport = (value: unknown): [number, number, number] => {
  const viewport = value as
    | { x?: unknown; y?: unknown; zoom?: unknown }
    | undefined;
  const zoom = viewport?.zoom;
  const x = viewport?.x;
  const y = viewport?.y;
  return [
    finite(x) ? x : 0,
    finite(y) ? y : 0,
    finite(zoom) && zoom > 0 ? zoom : 1,
  ];
};

export const parseAgentBoardContext = (raw: string): IAgentBoardContext => {
  try {
    const value = JSON.parse(raw) as {
      selected?: unknown;
      viewport?: unknown;
    };
    return {
      selected: readSelected(value.selected),
      viewport: readViewport(value.viewport),
    };
  } catch {
    return { selected: [], viewport: [0, 0, 1] };
  }
};

const objectView = (
  snapshot: IBoardSnapshot,
  id: string,
  fullText: boolean,
) => {
  const object = snapshot.doc.objects[id];
  const point = snapshot.positions[id];
  const size = snapshot.doc.sizes[id];
  if (!object || !point || !size) return null;
  const code = boardCodeMeta(object);
  return {
    id,
    kind: code ? "code" : object.kind,
    text: fullText && !code ? object.text : object.text.slice(0, 300),
    pos: [point.x, point.y],
    size: [size.width, size.height],
    color: object.color,
    textColor: object.textColor,
    align: object.align,
    fontSize: object.fontSize,
    code: code ?? undefined,
  };
};

export const boardOutline = (
  snapshot: IBoardSnapshot,
  context: IAgentBoardContext,
  limit = 30,
) => {
  const selected = [
    ...new Set(context.selected.filter(id => snapshot.doc.objects[id])),
  ];
  const rest = snapshot.doc.order.filter(id => !selected.includes(id));
  const ids = [...selected, ...rest].slice(0, Math.max(1, Math.min(limit, 80)));
  return {
    title: snapshot.doc.title,
    n: snapshot.doc.order.length,
    e: snapshot.doc.connectors.length,
    sel: selected,
    vp: context.viewport,
    connectors: snapshot.doc.connectors.slice(0, 40).map(connector => ({
      id: connector.id,
      from: connector.from.objectId,
      to: connector.to.objectId,
      label: connector.label,
    })),
    groups: (snapshot.doc.groups ?? []).slice(0, 40).map(group => ({
      id: group.id,
      objects: group.objectIds,
    })),
    objects: ids.flatMap(id => {
      const view = objectView(snapshot, id, false);
      return view ? [view] : [];
    }),
  };
};

export const boardRead = (
  snapshot: IBoardSnapshot,
  ids: string[],
  fields?: string[],
) => {
  const allow = fields?.length
    ? new Set(fields)
    : new Set(["text", "pos", "size", "color", "code"]);
  let remaining = 20_000;
  const objects = [...new Set(ids)].slice(0, 20).flatMap(id => {
    const view = objectView(snapshot, id, true);
    if (!view) return [];
    if (view.code) {
      return [
        {
          ...view,
          text: "",
          hint: `Use board_code({id:"${id}"}) for the code body.`,
        },
      ];
    }
    const text = view.text.slice(0, Math.max(0, remaining));
    remaining -= text.length;
    const filtered = Object.fromEntries(
      Object.entries({ ...view, text }).filter(([key]) => allow.has(key)),
    );
    return [filtered];
  });
  return {
    title: snapshot.doc.title,
    objects,
    groups: (snapshot.doc.groups ?? [])
      .filter(group => group.objectIds.some(id => ids.includes(id)))
      .map(group => ({ id: group.id, objects: group.objectIds })),
  };
};

export const boardSearch = (
  snapshot: IBoardSnapshot,
  query: string,
  limit = 10,
) => {
  const needle = query.trim().toLowerCase();
  if (!needle) return { query, results: [] };
  const results = snapshot.doc.order.flatMap(id => {
    const object = snapshot.doc.objects[id];
    if (!object || !object.text.toLowerCase().includes(needle)) return [];
    return [
      {
        id,
        kind: boardCodeMeta(object) ? "code" : object.kind,
        text: object.text.slice(0, 200),
      },
    ];
  });
  return {
    query,
    results: results.slice(0, Math.max(1, Math.min(limit, 20))),
  };
};

export const boardRegion = (
  snapshot: IBoardSnapshot,
  area: { x: number; y: number; width: number; height: number },
  limit = 20,
) => {
  const results = snapshot.doc.order.flatMap(id => {
    const point = snapshot.positions[id];
    const size = snapshot.doc.sizes[id];
    const object = snapshot.doc.objects[id];
    if (!point || !size || !object) return [];
    const overlaps =
      point.x < area.x + area.width &&
      point.x + size.width > area.x &&
      point.y < area.y + area.height &&
      point.y + size.height > area.y;
    if (!overlaps) return [];
    return [{ id, kind: object.kind, pos: [point.x, point.y] }];
  });
  return {
    area,
    results: results.slice(0, Math.max(1, Math.min(limit, 40))),
  };
};

export const readBoardCode = (
  snapshot: IBoardSnapshot,
  id: string,
  startLine = 1,
  endLine?: number,
) => {
  const object = snapshot.doc.objects[id];
  const code = object ? boardCodeMeta(object) : null;
  if (!object || !code) return null;
  const lines = object.text.split("\n");
  const start = Math.max(1, Math.min(startLine, lines.length));
  const end = Math.max(
    start,
    Math.min(endLine ?? start + 79, start + 119, lines.length),
  );
  const body = lines
    .slice(start - 1, end)
    .map((line, index) => `${start + index} ${line.slice(0, 500)}`)
    .join("\n")
    .slice(0, 8_000);
  return {
    id,
    lang: code.lang,
    lines: code.lines,
    h: code.h,
    start,
    end,
    more: end < lines.length ? end + 1 : null,
    text: body,
  };
};
