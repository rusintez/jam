import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import {
  DownloadIcon,
  ImageIcon,
  RotateCcwIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import {
  clampImageTransform,
  IMAGE_MAX_SCALE,
  IMAGE_MIN_SCALE,
  INITIAL_IMAGE_TRANSFORM,
  panImageBy,
  pinchImage,
  pointDistance,
  pointMidpoint,
  wheelZoomFactor,
  zoomImageAt,
  type IImagePoint,
  type IImageSize,
  type IImageTransform,
} from "../engine/image-zoom";

type IRect = { left: number; top: number; width: number; height: number };
type IGesture =
  | {
      kind: "pan";
      pointerId: number;
      startPoint: IImagePoint;
      startTransform: IImageTransform;
    }
  | {
      kind: "pinch";
      startDistance: number;
      startMid: IImagePoint;
      startTransform: IImageTransform;
    };
type ITap = { time: number; x: number; y: number };
type IPointerSession = {
  pointers: Map<number, IImagePoint>;
  gesture: IGesture | null;
  rect: IRect | null;
  lastTap: ITap | null;
  lastTouchAt: number;
};
type IImageZoomState = {
  imageSize: IImageSize;
  transform: IImageTransform;
  transformRef: { current: IImageTransform };
  updateTransform: (next: IImageTransform) => void;
  reset: () => void;
  onImageLoad: (event: React.SyntheticEvent<HTMLImageElement>) => void;
};
type IGestureParams = {
  imageSize: IImageSize;
  transformRef: { current: IImageTransform };
  updateTransform: (next: IImageTransform) => void;
  zoomAt: (focal: IImagePoint, factor: number) => void;
  toggleZoomAt: (focal: IImagePoint) => void;
};

const rectOf = (element: HTMLElement): IRect => {
  const rect = element.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
};

const pointFor = (
  clientX: number,
  clientY: number,
  rect: IRect,
): IImagePoint => ({
  x: clientX - (rect.left + rect.width / 2),
  y: clientY - (rect.top + rect.height / 2),
});

const pinchGestureOf = (
  pointers: Map<number, IImagePoint>,
  transform: IImageTransform,
): IGesture | null => {
  const points = [...pointers.values()];
  if (points.length < 2) return null;
  const distance = pointDistance(points[0]!, points[1]!);
  if (distance <= 0) return null;
  return {
    kind: "pinch",
    startDistance: distance,
    startMid: pointMidpoint(points[0]!, points[1]!),
    startTransform: transform,
  };
};

const createPointerSession = (): IPointerSession => ({
  pointers: new Map(),
  gesture: null,
  rect: null,
  lastTap: null,
  lastTouchAt: 0,
});

const handlePointerDown = (
  session: IPointerSession,
  params: IGestureParams,
  event: React.PointerEvent<HTMLDivElement>,
) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const rect = rectOf(event.currentTarget);
  session.rect = rect;
  event.currentTarget.setPointerCapture(event.pointerId);
  const point = pointFor(event.clientX, event.clientY, rect);
  session.pointers.set(event.pointerId, point);
  if (session.pointers.size === 1) {
    session.gesture = {
      kind: "pan",
      pointerId: event.pointerId,
      startPoint: point,
      startTransform: params.transformRef.current,
    };
    return;
  }
  session.gesture = pinchGestureOf(
    session.pointers,
    params.transformRef.current,
  );
};

const handlePointerMove = (
  session: IPointerSession,
  params: IGestureParams,
  event: React.PointerEvent<HTMLDivElement>,
) => {
  const rect = session.rect ?? rectOf(event.currentTarget);
  session.rect = rect;
  const point = pointFor(event.clientX, event.clientY, rect);
  session.pointers.set(event.pointerId, point);
  const gesture = session.gesture;
  if (!gesture) return;
  const viewport = { width: rect.width, height: rect.height };
  if (gesture.kind === "pinch" && session.pointers.size >= 2) {
    const points = [...session.pointers.values()];
    const ratio = pointDistance(points[0]!, points[1]!) / gesture.startDistance;
    params.updateTransform(
      pinchImage(
        gesture.startTransform,
        gesture.startMid,
        pointMidpoint(points[0]!, points[1]!),
        ratio,
        viewport,
        params.imageSize,
      ),
    );
    return;
  }
  if (gesture.kind !== "pan" || gesture.pointerId !== event.pointerId) return;
  params.updateTransform(
    panImageBy(
      gesture.startTransform,
      viewport,
      params.imageSize,
      point.x - gesture.startPoint.x,
      point.y - gesture.startPoint.y,
    ),
  );
};

const recordTouchTap = (
  session: IPointerSession,
  params: IGestureParams,
  gesture: Extract<IGesture, { kind: "pan" }>,
  point: IImagePoint,
) => {
  const now = performance.now();
  session.lastTouchAt = now;
  if (pointDistance(point, gesture.startPoint) >= 12) {
    session.lastTap = null;
    return;
  }
  const previous = session.lastTap;
  if (
    previous &&
    now - previous.time < 320 &&
    pointDistance(point, previous) < 36
  ) {
    session.lastTap = null;
    params.toggleZoomAt(point);
    return;
  }
  session.lastTap = { time: now, x: point.x, y: point.y };
};

const rebaseGesture = (session: IPointerSession, params: IGestureParams) => {
  const entries = [...session.pointers.entries()];
  if (entries.length === 1) {
    const [pointerId, startPoint] = entries[0]!;
    session.gesture = {
      kind: "pan",
      pointerId,
      startPoint,
      startTransform: params.transformRef.current,
    };
    return;
  }
  session.gesture =
    entries.length >= 2
      ? pinchGestureOf(session.pointers, params.transformRef.current)
      : null;
};

const maybeRecordTap = (
  session: IPointerSession,
  params: IGestureParams,
  event: React.PointerEvent<HTMLDivElement>,
  point: IImagePoint,
  cancelled: boolean,
) => {
  const gesture = session.gesture;
  if (
    cancelled ||
    event.pointerType !== "touch" ||
    session.pointers.size !== 1 ||
    gesture?.kind !== "pan"
  ) {
    return;
  }
  recordTouchTap(session, params, gesture, point);
};

const handlePointerEnd = (
  session: IPointerSession,
  params: IGestureParams,
  event: React.PointerEvent<HTMLDivElement>,
  cancelled: boolean,
) => {
  const rect = session.rect ?? rectOf(event.currentTarget);
  const point = pointFor(event.clientX, event.clientY, rect);
  maybeRecordTap(session, params, event, point, cancelled);
  session.pointers.delete(event.pointerId);
  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
  if (session.pointers.size === 0) {
    session.gesture = null;
    session.rect = null;
    return;
  }
  rebaseGesture(session, params);
};

const handleDoubleClick = (
  session: IPointerSession,
  params: IGestureParams,
  event: React.MouseEvent<HTMLDivElement>,
) => {
  if (performance.now() - session.lastTouchAt < 600) return;
  const rect = rectOf(event.currentTarget);
  params.toggleZoomAt(pointFor(event.clientX, event.clientY, rect));
};

const useImageViewport = (
  viewportRef: React.RefObject<HTMLDivElement | null>,
) => {
  const [viewport, setViewport] = React.useState<IImageSize>({
    width: 0,
    height: 0,
  });
  React.useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const sync = () =>
      setViewport({ width: element.clientWidth, height: element.clientHeight });
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    return () => observer.disconnect();
  }, [viewportRef]);
  return viewport;
};

const useImageZoom = (viewport: IImageSize): IImageZoomState => {
  const [imageSize, setImageSize] = React.useState<IImageSize>({
    width: 0,
    height: 0,
  });
  const [transform, setTransformState] = React.useState(
    INITIAL_IMAGE_TRANSFORM,
  );
  const transformRef = React.useRef(transform);
  const updateTransform = React.useCallback((next: IImageTransform) => {
    transformRef.current = next;
    setTransformState(next);
  }, []);
  const reset = React.useCallback(
    () => updateTransform(INITIAL_IMAGE_TRANSFORM),
    [updateTransform],
  );
  const onImageLoad = React.useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget;
      setImageSize({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      updateTransform(INITIAL_IMAGE_TRANSFORM);
    },
    [updateTransform],
  );
  React.useEffect(() => {
    if (!imageSize.width || !viewport.width || !viewport.height) return;
    updateTransform(
      clampImageTransform(transformRef.current, viewport, imageSize),
    );
  }, [imageSize, updateTransform, viewport]);
  return {
    imageSize,
    transform,
    transformRef,
    updateTransform,
    reset,
    onImageLoad,
  };
};

const useImageWheelZoom = (
  viewportRef: React.RefObject<HTMLDivElement | null>,
  zoomAt: (focal: IImagePoint, factor: number) => void,
) => {
  React.useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element | null)?.closest(".shell-image-controls")) {
        return;
      }
      event.preventDefault();
      const rect = rectOf(element);
      zoomAt(
        pointFor(event.clientX, event.clientY, rect),
        wheelZoomFactor(event.deltaY),
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [viewportRef, zoomAt]);
};

const useImageZoomActions = (
  viewportRef: React.RefObject<HTMLDivElement | null>,
  viewport: IImageSize,
  zoom: IImageZoomState,
) => {
  const { imageSize, transformRef, updateTransform } = zoom;
  const zoomAt = React.useCallback(
    (focal: IImagePoint, factor: number) => {
      const current = transformRef.current;
      updateTransform(
        zoomImageAt(
          current,
          viewport,
          imageSize,
          current.scale * factor,
          focal,
        ),
      );
    },
    [imageSize, transformRef, updateTransform, viewport],
  );
  const toggleZoomAt = React.useCallback(
    (focal: IImagePoint) => {
      const current = transformRef.current;
      if (current.scale > 1.05) {
        updateTransform(INITIAL_IMAGE_TRANSFORM);
        return;
      }
      updateTransform(zoomImageAt(current, viewport, imageSize, 2, focal));
    },
    [imageSize, transformRef, updateTransform, viewport],
  );
  useImageWheelZoom(viewportRef, zoomAt);
  return {
    zoomAt,
    toggleZoomAt,
    zoomIn: () => zoomAt({ x: 0, y: 0 }, 1.25),
    zoomOut: () => zoomAt({ x: 0, y: 0 }, 0.8),
  };
};

const useImagePointerGestures = (params: IGestureParams) => {
  const paramsRef = React.useRef(params);
  React.useEffect(() => {
    paramsRef.current = params;
  });
  const sessionRef = React.useRef<IPointerSession>(createPointerSession());
  return {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) =>
      handlePointerDown(sessionRef.current, paramsRef.current, event),
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) =>
      handlePointerMove(sessionRef.current, paramsRef.current, event),
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) =>
      handlePointerEnd(sessionRef.current, paramsRef.current, event, false),
    onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) =>
      handlePointerEnd(sessionRef.current, paramsRef.current, event, true),
    onDoubleClick: (event: React.MouseEvent<HTMLDivElement>) =>
      handleDoubleClick(sessionRef.current, paramsRef.current, event),
  };
};

const stopEvent = (event: React.SyntheticEvent) => event.stopPropagation();

const ImageDialogHeader = ({
  name,
  subtitle,
  downloadUrl,
  onClose,
}: {
  name: string;
  subtitle: string;
  downloadUrl: string;
  onClose: () => void;
}) => (
  <header className="shell-dialog-head shell-image-head">
    <div className="shell-image-head-title">
      <ImageIcon size={16} aria-hidden="true" />
      <div>
        <DialogTitle className="shell-dialog-title">{name}</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {subtitle}
        </DialogDescription>
      </div>
    </div>
    <div className="shell-markdown-dialog-actions">
      <a
        className="shell-file-download"
        href={downloadUrl}
        download={name}
        aria-label={`Download ${name}`}
        title="Download"
      >
        <DownloadIcon size={14} aria-hidden="true" />
      </a>
      <Button
        className="shell-markdown-close"
        aria-label="Close image preview"
        title="Close"
        onClick={onClose}
      >
        <XIcon size={16} />
      </Button>
    </div>
  </header>
);

const ImageControls = ({
  scale,
  onZoomOut,
  onReset,
  onZoomIn,
}: {
  scale: number;
  onZoomOut: () => void;
  onReset: () => void;
  onZoomIn: () => void;
}) => (
  <div
    className="shell-image-controls"
    onPointerDown={stopEvent}
    onPointerUp={stopEvent}
    onClick={stopEvent}
    onDoubleClick={stopEvent}
  >
    <Button
      className="shell-image-control"
      aria-label="Zoom out"
      title="Zoom out"
      disabled={scale <= IMAGE_MIN_SCALE}
      onClick={onZoomOut}
    >
      <ZoomOutIcon size={16} />
    </Button>
    <Button
      className="shell-image-control shell-image-zoom-value"
      aria-label="Reset zoom"
      title="Reset zoom"
      onClick={onReset}
    >
      <RotateCcwIcon size={13} aria-hidden="true" />
      {Math.round(scale * 100)}%
    </Button>
    <Button
      className="shell-image-control"
      aria-label="Zoom in"
      title="Zoom in"
      disabled={scale >= IMAGE_MAX_SCALE}
      onClick={onZoomIn}
    >
      <ZoomInIcon size={16} />
    </Button>
  </div>
);

const useImageStage = () => {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const [error, setError] = React.useState(false);
  const viewport = useImageViewport(viewportRef);
  const zoom = useImageZoom(viewport);
  const actions = useImageZoomActions(viewportRef, viewport, zoom);
  const gestures = useImagePointerGestures({
    imageSize: zoom.imageSize,
    transformRef: zoom.transformRef,
    updateTransform: zoom.updateTransform,
    zoomAt: actions.zoomAt,
    toggleZoomAt: actions.toggleZoomAt,
  });
  return { viewportRef, error, setError, zoom, actions, gestures };
};

const ImageZoomStage = ({ src, alt }: { src: string; alt: string }) => {
  const { viewportRef, error, setError, zoom, actions, gestures } =
    useImageStage();
  const transform = `translate3d(${zoom.transform.x}px, ${zoom.transform.y}px, 0) scale(${zoom.transform.scale})`;
  return (
    <div ref={viewportRef} className="shell-image-viewer" {...gestures}>
      <img
        className="shell-image-stage"
        src={src}
        alt={alt}
        draggable={false}
        onLoad={zoom.onImageLoad}
        onError={() => setError(true)}
        style={{ transform }}
      />
      {error ? (
        <p className="shell-image-error" role="alert">
          Could not load image
        </p>
      ) : null}
      <ImageControls
        scale={zoom.transform.scale}
        onZoomOut={actions.zoomOut}
        onReset={zoom.reset}
        onZoomIn={actions.zoomIn}
      />
    </div>
  );
};

export function ImagePreviewDialog({
  name,
  subtitle,
  src,
  downloadUrl,
  onClose,
}: {
  name: string;
  subtitle: string;
  src: string;
  downloadUrl: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-image-dialog">
        <ImageDialogHeader
          name={name}
          subtitle={subtitle}
          downloadUrl={downloadUrl}
          onClose={onClose}
        />
        <ImageZoomStage src={src} alt={name} />
      </DialogContent>
    </Dialog>
  );
}
