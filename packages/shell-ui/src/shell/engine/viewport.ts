export type IViewportMetrics = {
  visualHeight: number;
  innerHeight: number;
  offsetTop: number;
  standalone: boolean;
  keyboardFocused?: boolean;
};

export type IViewportStyle = {
  height: string;
  top: string;
};

const KEYBOARD_GAP_PX = 100;

export const shellViewportStyle = (
  metrics: IViewportMetrics,
): IViewportStyle => {
  const viewportGap =
    metrics.innerHeight - metrics.visualHeight > KEYBOARD_GAP_PX;
  const keyboardOpen = metrics.keyboardFocused === true || viewportGap;
  const fullStandalone = metrics.standalone && !keyboardOpen;
  return {
    height: fullStandalone ? "100vh" : `${Math.round(metrics.visualHeight)}px`,
    top: fullStandalone ? "0px" : `${Math.round(metrics.offsetTop)}px`,
  };
};
