import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { connectorStyle } from "../model";
import { TrashIcon } from "../icons/icons";
import {
  EdgeCapMenu,
  EdgeColorMenu,
  EdgeDashMenu,
  EdgeShapeMenu,
} from "./edge-popovers";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;
type MenuKey = "start" | "middle" | "end" | "shape" | "color" | null;
type Toggle = (menu: MenuKey) => void;

export function ConnectorGroups({
  style,
  openMenu,
  toggle,
  choose,
}: {
  style: ReturnType<typeof connectorStyle>;
  openMenu: MenuKey;
  toggle: Toggle;
  choose: (patch: Parameters<BoardApi["setConnectorStyle"]>[1]) => void;
}) {
  return (
    <>
      <EdgeCapMenu
        side="start"
        current={style.start}
        open={openMenu === "start"}
        toggle={() => toggle("start")}
        choose={start => choose({ start })}
      />
      <EdgeDashMenu
        dashed={style.dash === "dashed"}
        open={openMenu === "middle"}
        toggle={() => toggle("middle")}
        choose={dash => choose({ dash: dash ? "dashed" : "solid" })}
      />
      <EdgeCapMenu
        side="end"
        current={style.end}
        open={openMenu === "end"}
        toggle={() => toggle("end")}
        choose={end => choose({ end })}
      />
      <EdgeShapeMenu
        join={style.join}
        open={openMenu === "shape"}
        toggle={() => toggle("shape")}
        choose={join => choose({ join })}
      />
      <EdgeColorMenu
        color={style.color}
        open={openMenu === "color"}
        toggle={() => toggle("color")}
        choose={color => choose({ color })}
      />
    </>
  );
}

export function ConnectorDelete({ id, api }: { id: string; api: BoardApi }) {
  return (
    <button
      type="button"
      className="board-sel-action board-sel-action--danger"
      aria-label="Delete connection"
      title="Delete connection"
      onClick={() => api.deleteConnector(id)}
    >
      {TrashIcon}
    </button>
  );
}

export function useConnectorMenuDismiss(
  openMenu: MenuKey,
  ref: React.RefObject<HTMLDivElement | null>,
  close: () => void,
) {
  React.useEffect(() => {
    if (!openMenu) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [openMenu, ref, close]);
}

export const selectedConnector = (state: BoardState, id: string | null) =>
  id ? (state.doc.connectors.find(item => item.id === id) ?? null) : null;

export function ConnectorMenu({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const [openMenu, setOpenMenu] = React.useState<MenuKey>(null);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const id = state.selectedConnector;
  const connector = selectedConnector(state, id);
  useConnectorMenuDismiss(openMenu, anchorRef, () => setOpenMenu(null));
  if (!id || !connector) return null;
  const style = connectorStyle(connector);
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  const xs = route.map(point => point.x);
  const ys = route.map(point => point.y);
  const mid = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: Math.min(...ys),
  };
  const toggle: Toggle = menu =>
    setOpenMenu(current => (current === menu ? null : menu));
  const choose = (patch: Parameters<typeof api.setConnectorStyle>[1]) => {
    api.setConnectorStyle(id, patch);
    setOpenMenu(null);
  };
  return (
    <div
      ref={anchorRef}
      className="board-edge-menu-anchor"
      style={{ left: mid.x, top: mid.y }}
    >
      <div
        className="board-edge-menu"
        onPointerDown={event => event.stopPropagation()}
      >
        <ConnectorGroups
          style={style}
          openMenu={openMenu}
          toggle={toggle}
          choose={choose}
        />
        <ConnectorDelete id={id} api={api} />
      </div>
    </div>
  );
}
