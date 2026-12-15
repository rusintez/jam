import * as React from "react";
import { useDismiss, useFullscreen } from "./zoom/hooks";
import { ZoomControl } from "./zoom/zoom-menu";
import { ViewMenu } from "./zoom/view-menu";
import {
  FitButton,
  FullscreenButton,
  MoreButton,
  ThemeButton,
} from "./zoom/buttons";
import type { ViewProps } from "./zoom/types";

export function ZoomBar(props: ViewProps) {
  const { state, api } = props;
  const [viewMenu, setViewMenu] = React.useState(false);
  const [zoomMenu, setZoomMenu] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const { fullscreen, canFullscreen } = useFullscreen();
  useDismiss(ref, viewMenu || zoomMenu, () => {
    setViewMenu(false);
    setZoomMenu(false);
  });
  return (
    <div
      ref={ref}
      className="board-zoom"
      role="group"
      aria-label="Zoom and view"
    >
      <ZoomControl
        state={state}
        api={api}
        open={zoomMenu}
        onToggle={() => setZoomMenu(open => !open)}
        onClose={() => setZoomMenu(false)}
      />
      <FitButton api={api} />
      {props.compactView ? null : (
        <>
          <span className="board-sel-divider" />
          <ThemeButton state={state} api={api} />
          <FullscreenButton
            fullscreen={fullscreen}
            canFullscreen={canFullscreen}
          />
          <span className="board-sel-divider" />
        </>
      )}
      <MoreButton open={viewMenu} onToggle={() => setViewMenu(open => !open)} />
      {viewMenu ? (
        <div onPointerDown={event => event.stopPropagation()}>
          <ViewMenu
            {...props}
            fullscreen={fullscreen}
            canFullscreen={canFullscreen}
            onClose={() => setViewMenu(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
