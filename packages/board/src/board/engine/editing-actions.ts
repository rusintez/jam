import type { BoardDoc, BoardSnapshot, Point, Tool } from "../model";
import type { BoardObject as BoardObjectModel } from "../model";
import { markdownModeDoc } from "./markdown-ops";
import { markdownParts } from "./text-fit";
import {
  codeBlockModeDoc,
  fitCodeHeightDoc,
  fitTextWidthDoc,
} from "./text-fit";
import { computeTextCommit, stickyHeightForObject } from "./text-commit";
import { setMarkdownTask } from "../markdown";

type IEditingState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  selectedConnector: string | null;
  editing: string | null;
  tool: Tool;
};

export type IEditingHost = {
  getState: () => IEditingState;
  setValue: (key: string, value: unknown, reason: string) => void;
  pushHistory: () => void;
  snapshot: () => BoardSnapshot;
  pushSnapshot: (entry: BoardSnapshot) => void;
  removeObject: (id: string, recordHistory?: boolean) => void;
};

type IEditSession = { snapshot: BoardSnapshot | null; historyPushed: boolean };

const beginEdit = (host: IEditingHost, session: IEditSession) => {
  return (id: string) => {
    if (host.getState().doc.objects[id]?.locked) return;
    const current = host.getState();
    const target = current.doc.objects[id];
    if (!target || target.kind === "image" || current.editing === id) return;
    host.setValue("selected", [id], "edit");
    host.setValue("selectedConnector", null, "edit");
    session.snapshot = host.snapshot();
    session.historyPushed = false;
    host.setValue("editing", id, "edit");
    if (current.tool !== "select") host.setValue("tool", "select", "edit");
  };
};

const fitStickyHeight = (host: IEditingHost) => {
  return (id: string, text: string, html: string) => {
    const current = host.getState();
    const object = current.doc.objects[id];
    const size = current.doc.sizes[id];
    if (!object || object.kind !== "sticky" || !size) return;
    const height = stickyHeightForObject(object, size, text, html);
    if (Math.abs(height - size.height) < 0.5) return;
    host.setValue(
      "doc",
      {
        ...current.doc,
        sizes: { ...current.doc.sizes, [id]: { ...size, height } },
      },
      "edit",
    );
  };
};

const finishEdit = (host: IEditingHost, session: IEditSession) => {
  host.setValue("editing", null, "edit");
  session.snapshot = null;
  session.historyPushed = false;
};

const pushEditHistory = (host: IEditingHost, session: IEditSession) => {
  if (!session.historyPushed && session.snapshot) {
    host.pushSnapshot(session.snapshot);
  }
};

const commitRemove = (
  host: IEditingHost,
  session: IEditSession,
  id: string,
) => {
  pushEditHistory(host, session);
  host.removeObject(id, false);
  session.snapshot = null;
  session.historyPushed = false;
};

const commitUpdate = (
  host: IEditingHost,
  state: IEditingState,
  id: string,
  result: {
    object: BoardObjectModel;
    size?: { width: number; height: number };
  },
) => {
  host.setValue(
    "doc",
    {
      ...state.doc,
      objects: { ...state.doc.objects, [id]: result.object },
      sizes: result.size
        ? { ...state.doc.sizes, [id]: result.size }
        : state.doc.sizes,
    },
    "edit",
  );
};

const commitText = (host: IEditingHost, session: IEditSession) => {
  return (
    id: string,
    text: string,
    html: string,
    height?: number,
    markdown?: string,
  ) => {
    const current = host.getState();
    const result = computeTextCommit(current, id, {
      text,
      html,
      height,
      markdown,
    });
    if (result.kind === "missing") {
      host.setValue("editing", null, "edit");
      return;
    }
    if (result.kind === "remove") {
      commitRemove(host, session, id);
      return;
    }
    if (result.kind === "unchanged") {
      finishEdit(host, session);
      return;
    }
    pushEditHistory(host, session);
    commitUpdate(host, current, id, result);
    finishEdit(host, session);
  };
};

const fitTextWidth = (host: IEditingHost, session: IEditSession) => {
  return (id: string, text: string, html: string) => {
    const doc = fitTextWidthDoc(host.getState(), id, text, html);
    if (!doc) return;
    if (session.snapshot && !session.historyPushed) {
      host.pushSnapshot(session.snapshot);
      session.historyPushed = true;
    }
    host.setValue("doc", doc, "edit");
  };
};

const fitCodeHeight = (host: IEditingHost) => {
  return (id: string, height: number) => {
    const doc = fitCodeHeightDoc(host.getState(), id, height);
    if (!doc) return;
    host.setValue("doc", doc, "edit");
  };
};

const setCodeBlockMode = (host: IEditingHost) => {
  return (id: string) => {
    const doc = codeBlockModeDoc(host.getState(), id);
    if (!doc) return;
    host.setValue("doc", doc, "edit");
  };
};

const setMarkdownMode = (host: IEditingHost) => {
  return (id: string, enabled: boolean) => {
    const doc = markdownModeDoc(host.getState(), id, enabled);
    if (!doc) return;
    host.pushHistory();
    host.setValue("doc", doc, "markdown");
  };
};

export const createEditingActions = (host: IEditingHost) => {
  const session: IEditSession = { snapshot: null, historyPushed: false };
  const commit = commitText(host, session);
  const commitMarkdown = (id: string, markdown: string, height?: number) => {
    const { html, text, fitted } = markdownParts(
      host.getState(),
      id,
      markdown,
      height,
    );
    commit(id, text, html, fitted, markdown);
  };
  const toggleMarkdownTask = (id: string, index: number, checked: boolean) => {
    const object = host.getState().doc.objects[id];
    if (!object || object.markdown === undefined) return;
    const next = setMarkdownTask(object.markdown, index, checked);
    if (next === object.markdown) return;
    commitMarkdown(id, next);
  };
  return {
    resetEditSession: () => {
      session.snapshot = null;
      session.historyPushed = false;
    },
    beginEdit: beginEdit(host, session),
    fitStickyHeight: fitStickyHeight(host),
    commitText: commit,
    commitMarkdown,
    toggleMarkdownTask,
    setMarkdownMode: setMarkdownMode(host),
    fitTextWidth: fitTextWidth(host, session),
    fitCodeHeight: fitCodeHeight(host),
    setCodeBlockMode: setCodeBlockMode(host),
  };
};
