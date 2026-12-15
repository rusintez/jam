import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import type { ResizeHandle } from "../engine/types";
import type { ConnectorSide } from "../model";

type BoardApi = TypesOf<typeof board>["api"];

type ISelectionControlsProps = {
  api: BoardApi;
  showAnchors: boolean;
};

const HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const ANCHORS: ConnectorSide[] = ["n", "e", "s", "w"];

export const SelectionControls = ({
  api,
  showAnchors,
}: ISelectionControlsProps) => (
  <>
    {HANDLES.map(handle => (
      <button
        key={handle}
        type="button"
        className={`board-handle board-handle--${handle}`}
        data-handle={handle}
        aria-label={`Resize ${handle}`}
        tabIndex={-1}
        onPointerDown={event => {
          event.preventDefault();
          event.stopPropagation();
          api.resizeSelect(handle, event.nativeEvent);
        }}
      />
    ))}
    {showAnchors
      ? ANCHORS.map(side => (
          <button
            key={side}
            type="button"
            className={`board-anchor board-anchor--${side}`}
            aria-label={`Connect from ${side}`}
            title="Drag to connect"
            tabIndex={-1}
            onPointerDown={event => {
              event.preventDefault();
              event.stopPropagation();
              api.startConnect(side, event.nativeEvent);
            }}
          />
        ))
      : null}
  </>
);
