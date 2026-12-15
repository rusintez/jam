import * as React from "react";
import { BOTTOM_TOOL_IDS, type BottomToolId } from "./bottom-layout";
import {
  BasicTools,
  CommentTool,
  SearchTools,
  ShapeMenu,
  TextSectionTools,
} from "./toolbar-items";
import type { ToolbarProps } from "./toolbar-types";

export { SHAPE_TOOLS } from "./toolbar-items";

function ReadOnlyToolbar({
  props,
  visible,
}: {
  props: ToolbarProps;
  visible: ReadonlySet<BottomToolId>;
}) {
  if (!props.canComment || !visible.has("comment")) return null;
  return (
    <div className="board-tools" role="toolbar" aria-label="Board tools">
      <CommentTool
        canComment={props.canComment}
        commentMode={props.commentMode}
        onToggleComment={props.onToggleComment}
        visible={visible}
      />
    </div>
  );
}

export function Toolbar(props: ToolbarProps) {
  const { state, api, readOnly } = props;
  const visible = new Set(props.visibleTools ?? BOTTOM_TOOL_IDS);
  const chooseTool = (tool: ToolbarProps["state"]["tool"]) => {
    props.onExitComment();
    api.setTool(tool);
  };
  if (readOnly) return <ReadOnlyToolbar props={props} visible={visible} />;
  return (
    <div className="board-tools" role="toolbar" aria-label="Board tools">
      <BasicTools state={state} chooseTool={chooseTool} visible={visible} />
      <ShapeMenu state={state} chooseTool={chooseTool} visible={visible} />
      <TextSectionTools
        state={state}
        chooseTool={chooseTool}
        visible={visible}
      />
      <SearchTools {...props} visible={visible} />
      <CommentTool
        canComment={props.canComment}
        commentMode={props.commentMode}
        onToggleComment={props.onToggleComment}
        visible={visible}
      />
    </div>
  );
}
