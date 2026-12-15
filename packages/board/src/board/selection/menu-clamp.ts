export const clampToolbarToViewport = (
  toolbar: HTMLDivElement,
  zoom: number,
) => {
  toolbar.style.left = "50%";
  toolbar.style.width = "";
  const margin = 8;
  const width = document.documentElement.clientWidth;
  const available = width - margin * 2;
  let rect = toolbar.getBoundingClientRect();
  if (rect.width > available) {
    toolbar.style.width = `${available}px`;
    rect = toolbar.getBoundingClientRect();
  }
  const overflowRight = rect.right - (width - margin);
  const overflowLeft = margin - rect.left;
  const shift =
    overflowRight > 0 ? overflowRight : overflowLeft > 0 ? -overflowLeft : 0;
  if (!shift) return;
  const safeZoom = zoom || 1;
  toolbar.style.left = `calc(50% + ${-shift / safeZoom}px)`;
};

type IViewportBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

const MARGIN = 8;
const GAP = 6;

const resetPopover = (menu: HTMLDivElement) => {
  menu.removeAttribute("data-placement");
  menu.style.transform = "";
  menu.style.maxHeight = "";
  menu.style.overflowY = "";
};

const viewportBounds = (): IViewportBounds => {
  const viewport = window.visualViewport;
  if (viewport) {
    return {
      left: viewport.offsetLeft,
      right: viewport.offsetLeft + viewport.width,
      top: viewport.offsetTop,
      bottom: viewport.offsetTop + viewport.height,
    };
  }
  return {
    left: 0,
    right: document.documentElement.clientWidth,
    top: 0,
    bottom: document.documentElement.clientHeight,
  };
};

const horizontalShift = (rect: DOMRect, viewport: IViewportBounds): number => {
  const overflowRight = rect.right - (viewport.right - MARGIN);
  if (overflowRight > 0) return -overflowRight;
  const overflowLeft = viewport.left + MARGIN - rect.left;
  return overflowLeft > 0 ? overflowLeft : 0;
};

const applyShift = (
  menu: HTMLDivElement,
  rect: DOMRect,
  viewport: IViewportBounds,
) => {
  const shift = horizontalShift(rect, viewport);
  if (shift) menu.style.transform = `translateX(${shift}px)`;
};

const capHeight = (
  menu: HTMLDivElement,
  available: number,
  floor: number,
  measuredHeight: number,
) => {
  if (Math.max(menu.scrollHeight, measuredHeight) <= available) return;
  menu.style.maxHeight = `${Math.max(floor, available)}px`;
  menu.style.overflowY = "auto";
};

const anchorSpace = (
  anchor: DOMRect,
  viewport: IViewportBounds,
): { above: number; below: number } => ({
  above: anchor.top - GAP - viewport.top - MARGIN,
  below: viewport.bottom - anchor.bottom - GAP - MARGIN,
});

const placeAnchored = (
  menu: HTMLDivElement,
  rect: DOMRect,
  viewport: IViewportBounds,
  anchor: DOMRect,
) => {
  const space = anchorSpace(anchor, viewport);
  const flipped =
    rect.bottom > viewport.bottom - MARGIN &&
    space.above > space.below &&
    space.above > 0;
  if (flipped) menu.dataset.placement = "up";
  applyShift(menu, rect, viewport);
  capHeight(menu, flipped ? space.above : space.below, 120, rect.height);
};

const placeFallback = (
  menu: HTMLDivElement,
  rect: DOMRect,
  viewport: IViewportBounds,
) => {
  applyShift(menu, rect, viewport);
  capHeight(menu, viewport.bottom - MARGIN - rect.top, 160, rect.height);
};

export const clampPopoverToViewport = (menu: HTMLDivElement) => {
  resetPopover(menu);
  const viewport = viewportBounds();
  const rect = menu.getBoundingClientRect();
  const anchor = menu.parentElement
    ?.querySelector<HTMLButtonElement>(":scope > button")
    ?.getBoundingClientRect();
  if (anchor) placeAnchored(menu, rect, viewport, anchor);
  else placeFallback(menu, rect, viewport);
};

export const clampColorMenuToViewport = clampPopoverToViewport;
