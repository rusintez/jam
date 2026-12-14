import { DEFAULT_SIZE, colorForKind, type ConnectorSide } from "../model";
import { markdownToHtml, markdownToText } from "../markdown";
import { snap } from "./geometry";
import type { ActionOf, IAgentBuild } from "./agent-action-types";

export const sideToward = (
  box: { x: number; y: number; width: number; height: number },
  target: { x: number; y: number; width: number; height: number },
): ConnectorSide => {
  const dx = target.x + target.width / 2 - (box.x + box.width / 2);
  const dy = target.y + target.height / 2 - (box.y + box.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "e" : "w";
  return dy >= 0 ? "s" : "n";
};

export const idFor = (ctx: IAgentBuild, requested?: string) =>
  requested && !ctx.objects[requested] ? requested : ctx.ids.objectId();

export const addBasic = (
  ctx: IAgentBuild,
  kind: "sticky" | "rect" | "ellipse" | "diamond",
  action: {
    id?: string;
    text?: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
  },
) => {
  const size = {
    width: snap(action.width ?? DEFAULT_SIZE[kind].width),
    height: snap(action.height ?? DEFAULT_SIZE[kind].height),
  };
  const id = idFor(ctx, action.id);
  ctx.objects[id] = {
    id,
    kind,
    text: action.text ?? "",
    color: colorForKind(kind),
  };
  ctx.sizes[id] = size;
  ctx.positions[id] = { x: snap(action.x), y: snap(action.y) };
  ctx.order.push(id);
};

export const codeHtml = (text: string, language: string) =>
  `<pre><code class="language-${language}">${text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")}</code></pre>`;

export const contentHtml = (
  content: { text: string; html?: string; code?: boolean },
  language: string,
) =>
  content.html ?? (content.code ? codeHtml(content.text, language) : undefined);

export const addText = (
  ctx: IAgentBuild,
  action: {
    id?: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
  },
  content: {
    text: string;
    html?: string;
    code?: boolean;
    language?: string;
  },
) => {
  const width = snap(action.width ?? 320);
  const height = snap(action.height ?? 120);
  const id = idFor(ctx, action.id);
  const language = (content.language ?? "plain").replace(/[^a-z0-9-]/gi, "");
  const html = contentHtml(content, language);
  ctx.objects[id] = {
    id,
    kind: "text",
    text: content.code ? "" : content.text,
    html,
    color: colorForKind("text"),
    autoWidth: false,
  };
  ctx.sizes[id] = { width, height };
  ctx.positions[id] = { x: snap(action.x), y: snap(action.y) };
  ctx.order.push(id);
};

export const addImage = (ctx: IAgentBuild, action: ActionOf<"add_image">) => {
  const width = snap(action.width ?? 320);
  const height = snap(action.height ?? 240);
  const id = idFor(ctx, action.id);
  const alt = (action.alt ?? "Image")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
  ctx.objects[id] = {
    id,
    kind: "image",
    text: "",
    html: `<img src="${action.src}" alt="${alt}"${action.icon ? ' data-icon="true"' : ""} />`,
    color: colorForKind("image"),
  };
  ctx.sizes[id] = { width, height };
  ctx.positions[id] = { x: snap(action.x), y: snap(action.y) };
  ctx.order.push(id);
};

export const updateText = (
  ctx: IAgentBuild,
  action: ActionOf<"update_text">,
) => {
  const object = ctx.objects[action.objectId];
  if (!object) return;
  ctx.objects[action.objectId] =
    object.markdown === undefined
      ? { ...object, text: action.text, html: undefined }
      : {
          ...object,
          markdown: action.text,
          text: markdownToText(action.text),
          html: markdownToHtml(action.text) || undefined,
        };
};
export const canAddConnector = (
  ctx: IAgentBuild,
  action: ActionOf<"add_connector">,
) =>
  Boolean(ctx.objects[action.fromId]) &&
  Boolean(ctx.objects[action.toId]) &&
  action.fromId !== action.toId &&
  !ctx.connectors.some(
    connector =>
      connector.from.objectId === action.fromId &&
      connector.to.objectId === action.toId,
  );

export const localBox = (ctx: IAgentBuild, id: string) => {
  const position = ctx.positions[id];
  const size = ctx.sizes[id];
  return ctx.objects[id] && position && size
    ? { x: position.x, y: position.y, width: size.width, height: size.height }
    : null;
};

export const addConnector = (
  ctx: IAgentBuild,
  action: ActionOf<"add_connector">,
) => {
  if (!canAddConnector(ctx, action)) return;
  const from = localBox(ctx, action.fromId);
  const to = localBox(ctx, action.toId);
  if (!from || !to) return;
  ctx.connectors.push({
    id: `c-${ctx.connectorCounter++}`,
    from: {
      objectId: action.fromId,
      side: action.fromSide ?? sideToward(from, to),
    },
    to: {
      objectId: action.toId,
      side: action.toSide ?? sideToward(to, from),
    },
    label: action.label,
    join: action.join,
    start: action.start,
    end: action.end ?? "arrow",
  });
};
export const addSticky = (ctx: IAgentBuild, action: ActionOf<"add_sticky">) =>
  addBasic(ctx, "sticky", action);

export const addShape = (ctx: IAgentBuild, action: ActionOf<"add_shape">) => {
  addBasic(ctx, action.kind, action);
  const id = ctx.order[ctx.order.length - 1];
  const shape = ctx.objects[id];
  if (shape && action.text) shape.text = action.text;
};

export const addTextAction = (ctx: IAgentBuild, action: ActionOf<"add_text">) =>
  addText(ctx, action, { text: action.text });

export const addCodeAction = (
  ctx: IAgentBuild,
  action: ActionOf<"add_code_block">,
) =>
  addText(ctx, action, {
    text: action.code,
    code: true,
    language: action.language,
  });
