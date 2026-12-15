import { focusCode } from "./dom";
import { imageDisplaySize, normalizeImagePatch } from "./image-ops";
import { planObjectCreation } from "./create-object";
import type { createBoardIds } from "./ids";
import type { BoardDoc, ObjectKind, Point } from "../model";

type IObjectState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

export type IObjectCreationHost = {
  getState: () => IObjectState;
  setValue: (key: string, value: unknown, reason: string) => void;
  pushHistory: () => void;
  ids: Pick<ReturnType<typeof createBoardIds>, "objectId">;
  center: () => Point;
  resetEditSession: () => void;
};

type ICreateContent = {
  text?: string;
  html?: string;
  size?: { width: number; height: number };
  autoWidth?: boolean;
};

const addObject = (host: IObjectCreationHost) => {
  return (
    kind: ObjectKind,
    at?: Point,
    bounds?: { x: number; y: number; width: number; height: number },
    content?: ICreateContent,
  ) => {
    const state = host.getState();
    host.resetEditSession();
    const plan = planObjectCreation({
      kind,
      point: at ?? host.center(),
      bounds,
      content,
      id: host.ids.objectId(),
    });
    host.pushHistory();
    host.setValue(
      "doc",
      {
        ...state.doc,
        objects: { ...state.doc.objects, [plan.id]: plan.object },
        sizes: { ...state.doc.sizes, [plan.id]: { ...plan.size } },
        order:
          kind === "section"
            ? [plan.id, ...state.doc.order]
            : [...state.doc.order, plan.id],
      },
      "create",
    );
    host.setValue(
      "positions",
      { ...state.positions, [plan.id]: plan.position },
      "create",
    );
    host.setValue("selected", [plan.id], "create");
    host.setValue("selectedConnector", null, "create");
    host.setValue(
      "editing",
      kind === "image" || kind === "section" ? null : plan.id,
      "create",
    );
    host.setValue("tool", "select", "create");
  };
};

const addCodeBlock = (
  host: IObjectCreationHost,
  add: ReturnType<typeof addObject>,
) => {
  return () => {
    add("text", undefined, undefined, {
      text: "",
      html: '<pre><code class="language-auto"></code></pre>',
      size: { width: 420, height: 180 },
      autoWidth: false,
    });
    requestAnimationFrame(() => {
      if (!focusCode()) requestAnimationFrame(focusCode);
    });
  };
};

const addImage = (
  host: IObjectCreationHost,
  add: ReturnType<typeof addObject>,
) => {
  return (
    src: string,
    width: number,
    height: number,
    at?: Point,
    alt = "Image",
    icon = false,
  ) => {
    if (
      !/^data:image\/(?:png|jpeg|gif|webp|svg\+xml);/i.test(src) &&
      !/^\/api\/assets\/[^/]+\/[^/]+$/.test(src)
    ) {
      return;
    }
    const size = imageDisplaySize(width, height, icon);
    const safeAlt = alt
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
    add("image", at, undefined, {
      html: `<img src="${src}" alt="${safeAlt}"${icon ? ' data-icon="true"' : ""} />`,
      size,
    });
  };
};

const normalizeImage = (host: IObjectCreationHost) => {
  return (id: string, naturalWidth: number, naturalHeight: number) => {
    const patch = normalizeImagePatch(
      host.getState(),
      id,
      naturalWidth,
      naturalHeight,
    );
    if (!patch) return;
    host.setValue("doc", patch.doc, "image");
    host.setValue("positions", patch.positions, "image");
  };
};

export const createObjectCreationActions = (host: IObjectCreationHost) => {
  const add = addObject(host);
  return {
    addObject: add,
    addCodeBlock: addCodeBlock(host, add),
    addImage: addImage(host, add),
    normalizeImage: normalizeImage(host),
  };
};
