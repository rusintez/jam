import * as React from "react";
import { zArtifactAnchor } from "@uikit/shell-api/contracts";
import {
  parsePreviewMetrics,
  type ICommentDraft,
  type IPoint,
  type IPreviewMetrics,
} from "../../engine/studio-comments";

const previewOriginOf = (url: string | null) => {
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

const zPreviewTarget = zArtifactAnchor.pick({ text: true, selector: true });

// One reply port per tap prevents a delayed response from updating another pin.
export const previewTarget = (
  frame: Window | null | undefined,
  url: string,
  point: IPoint,
): ICommentDraft["target"] => {
  const origin = previewOriginOf(url);
  if (!frame || !origin || typeof MessageChannel === "undefined")
    return Promise.resolve({});
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    const finish = (data?: unknown) => {
      clearTimeout(timer);
      port1.close();
      const result = zPreviewTarget.safeParse(data);
      resolve(result.success ? result.data : {});
    };
    const timer = setTimeout(finish, 500);
    port1.addEventListener("message", event => finish(event.data), {
      once: true,
    });
    port1.start();
    try {
      frame.postMessage({ type: "shell-preview:target", ...point }, origin, [
        port2,
      ]);
    } catch {
      port2.close();
      finish();
    }
  });
};

type IMetricsSnapshot = {
  key: string;
  metrics: IPreviewMetrics | null;
  dismissComments: boolean;
};

const usePreviewRequest = (
  iframeRef: React.RefObject<HTMLIFrameElement | null>,
  origin: string,
  frameKey: string,
  active: boolean,
) => {
  const requestMetrics = React.useCallback(() => {
    const frame = iframeRef.current?.contentWindow;
    if (!frame) return;
    frame.postMessage("shell-preview:request", origin || "*");
    frame.postMessage(
      { type: "shell-preview:comments", active },
      origin || "*",
    );
  }, [origin, active, iframeRef]);

  React.useEffect(() => {
    if (!frameKey) return;
    requestMetrics();
  }, [frameKey, requestMetrics]);

  return requestMetrics;
};

export const usePreviewBridge = (
  previewUrl: string | null,
  frameKey: string,
  onDismiss: (() => void) | null,
) => {
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const [snapshot, setSnapshot] = React.useState<IMetricsSnapshot>({
    key: frameKey,
    metrics: null,
    dismissComments: false,
  });
  const origin = React.useMemo(() => previewOriginOf(previewUrl), [previewUrl]);

  const requestMetrics = usePreviewRequest(
    iframeRef,
    origin,
    frameKey,
    !!onDismiss,
  );
  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        !iframeRef.current ||
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }
      if (origin && event.origin !== origin) return;
      if (event.data === "shell-preview:dismiss-comments") {
        onDismiss?.();
        return;
      }
      const next = parsePreviewMetrics(event.data);
      if (next)
        setSnapshot({
          key: frameKey,
          metrics: next,
          dismissComments: event.data.dismissComments === true,
        });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameKey, origin, onDismiss]);

  const metrics = snapshot.key === frameKey ? snapshot.metrics : null;
  const needsDismissLayer =
    !!onDismiss && !(metrics && snapshot.dismissComments);
  return { iframeRef, metrics, requestMetrics, needsDismissLayer };
};
