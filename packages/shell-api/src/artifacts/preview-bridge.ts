export const PREVIEW_BRIDGE_MARKER = "data-shell-preview-bridge";

const bridgeScript = `<script ${PREVIEW_BRIDGE_MARKER}>
(() => {
  let frame = 0;
  const send = () => {
    frame = 0;
    const root = document.documentElement;
    const body = document.body;
    window.parent.postMessage({
      type: "shell-preview:metrics",
      scrollX: window.scrollX || root.scrollLeft || 0,
      scrollY: window.scrollY || root.scrollTop || 0,
      scrollWidth: Math.max(root.scrollWidth, body ? body.scrollWidth : 0, window.innerWidth),
      scrollHeight: Math.max(root.scrollHeight, body ? body.scrollHeight : 0, window.innerHeight),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    }, "*");
  };
  const schedule = () => {
    if (frame) return;
    frame = window.requestAnimationFrame(send);
  };
  window.addEventListener("scroll", schedule, true);
  window.addEventListener("resize", schedule);
  window.addEventListener("load", schedule);
  document.addEventListener("DOMContentLoaded", schedule);
  window.addEventListener("message", event => {
    if (event.data === "shell-preview:request") schedule();
  });
  if (window.ResizeObserver && document.documentElement) {
    new ResizeObserver(schedule).observe(document.documentElement);
  }
  schedule();
})();
</script>`;

export const injectPreviewBridge = (html: string) => {
  if (html.includes(PREVIEW_BRIDGE_MARKER)) return html;
  const closing = html.search(/<\/body\s*>/i);
  if (closing === -1) return `${html}${bridgeScript}`;
  return `${html.slice(0, closing)}${bridgeScript}${html.slice(closing)}`;
};
