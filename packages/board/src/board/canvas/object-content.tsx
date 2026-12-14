import * as React from "react";
import type { BoardObject as BoardObjectModel } from "../model";
import { alignOf, COLORS, fontSizePx } from "../model";
import {
  getCodeHighlighterRevision,
  highlightRichHtml,
  subscribeCodeHighlighter,
} from "../code";
import { syncCodeGutters } from "./code-dom";
import { markdownToHtml } from "../markdown";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";

type BoardApi = TypesOf<typeof board>["api"];

export const DIAMOND_PATH =
  "M51.27 3.27 L96.73 48.73 Q98 50 96.73 51.27 L51.27 96.73 Q50 98 48.73 96.73 L3.27 51.27 Q2 50 3.27 48.73 L48.73 3.27 Q50 2 51.27 3.27 Z";

function useTaskToggle(
  ref: React.RefObject<HTMLDivElement | null>,
  object: BoardObjectModel,
  api: BoardApi,
) {
  return React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (object.markdown === undefined) return;
      const target = event.target;
      if (
        !(target instanceof HTMLInputElement) ||
        target.type !== "checkbox" ||
        !ref.current
      ) {
        return;
      }
      const boxes = Array.from(
        ref.current.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ),
      );
      const index = boxes.indexOf(target);
      if (index >= 0) api.toggleMarkdownTask(object.id, index, target.checked);
    },
    [api, object.id, object.markdown, ref],
  );
}

const textStyle = (object: BoardObjectModel): React.CSSProperties => {
  const style: React.CSSProperties = { textAlign: alignOf(object) };
  const size = fontSizePx(object);
  if (size) style.fontSize = size;
  if (object.kind === "text" && object.textColor) {
    style.color = "var(--label-text, inherit)";
  }
  return style;
};

function TextBody({
  object,
  className,
  api,
}: {
  object: BoardObjectModel;
  className: string;
  api: BoardApi;
}) {
  const source = React.useMemo(
    () =>
      object.markdown === undefined
        ? object.html
        : markdownToHtml(object.markdown),
    [object.html, object.markdown],
  );
  const hasCode = Boolean(source?.includes("<pre"));
  const revision = React.useSyncExternalStore(
    listener => subscribeCodeHighlighter(listener, hasCode),
    getCodeHighlighterRevision,
    () => 0,
  );
  const html = React.useMemo(
    () => highlightRichHtml(source, revision),
    [source, revision],
  );
  const ref = React.useRef<HTMLDivElement>(null);
  const toggleTask = useTaskToggle(ref, object, api);
  React.useEffect(() => {
    if (ref.current) syncCodeGutters(ref.current);
  });
  const style = textStyle(object);
  if (!source) {
    return (
      <div className={className} style={style}>
        {object.text}
      </div>
    );
  }
  return (
    <div
      ref={ref}
      className={`${className} board-text--rich`}
      style={style}
      onClick={toggleTask}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function DiamondBackground({ object }: { object: BoardObjectModel }) {
  const color = COLORS[object.color] ?? COLORS["shape-white"];
  return (
    <svg
      className="board-diamond-bg"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d={DIAMOND_PATH}
        fill={color.fill}
        stroke={color.border ?? "transparent"}
        strokeWidth="1.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function SectionContent({ object }: { object: BoardObjectModel }) {
  return (
    <div className="board-section-content">
      <span>{object.text.trim() || "Section"}</span>
    </div>
  );
}

function ImageContent({
  object,
  api,
}: {
  object: BoardObjectModel;
  api: BoardApi;
}) {
  const source = /<img\b[^>]*\bsrc="([^"]+)"/i.exec(object.html ?? "")?.[1];
  if (!source) return <div className="board-image" />;
  return (
    <div className="board-image">
      <img
        src={source}
        alt=""
        draggable={false}
        onLoad={event =>
          api.normalizeImage(
            object.id,
            event.currentTarget.naturalWidth,
            event.currentTarget.naturalHeight,
          )
        }
      />
    </div>
  );
}

function textClass(object: BoardObjectModel) {
  if (object.kind === "diamond") return "board-text board-text--shape";
  if (object.kind === "text") return "board-text board-text--plain";
  return `board-text ${
    object.kind === "sticky" ? "board-text--sticky" : "board-text--shape"
  }`;
}

export function ObjectContent({
  object,
  api,
}: {
  object: BoardObjectModel;
  api: BoardApi;
}) {
  if (object.kind === "section") return <SectionContent object={object} />;
  if (object.kind === "image")
    return <ImageContent object={object} api={api} />;
  return <TextBody object={object} className={textClass(object)} api={api} />;
}

export function ObjectView({
  id,
  object,
  editing,
  api,
  ObjectEditor,
}: {
  id: string;
  object: BoardObjectModel;
  editing: boolean;
  api: BoardApi;
  ObjectEditor: React.ComponentType<{
    id: string;
    object: BoardObjectModel;
    api: BoardApi;
  }>;
}) {
  return (
    <>
      {object.kind === "diamond" ? <DiamondBackground object={object} /> : null}
      {editing ? (
        <ObjectEditor id={id} object={object} api={api} />
      ) : (
        <ObjectContent object={object} api={api} />
      )}
    </>
  );
}
