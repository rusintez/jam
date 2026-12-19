import * as React from "react";
import {
  parsePreviewMetrics,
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

type IMetricsSnapshot = {
  key: string;
  metrics: IPreviewMetrics | null;
};

export const usePreviewBridge = (
  previewUrl: string | null,
  frameKey: string,
) => {
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const [snapshot, setSnapshot] = React.useState<IMetricsSnapshot>({
    key: frameKey,
    metrics: null,
  });
  const origin = React.useMemo(() => previewOriginOf(previewUrl), [previewUrl]);

  const requestMetrics = React.useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage("shell-preview:request", "*");
  }, []);

  React.useEffect(() => {
    if (!frameKey) return;
    requestMetrics();
  }, [frameKey, requestMetrics]);

  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        !iframeRef.current ||
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }
      if (origin && event.origin !== origin) return;
      const next = parsePreviewMetrics(event.data);
      if (next) setSnapshot({ key: frameKey, metrics: next });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameKey, origin]);

  const metrics = snapshot.key === frameKey ? snapshot.metrics : null;
  return { iframeRef, metrics, requestMetrics };
};
