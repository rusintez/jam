export type IRevealRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export const fitsInViewport = (object: IRevealRect, visible: IRevealRect) => {
  const width = object.right - object.left;
  const height = object.bottom - object.top;
  const visibleWidth = visible.right - visible.left;
  const visibleHeight = visible.bottom - visible.top;
  return width <= visibleWidth && height <= visibleHeight;
};
