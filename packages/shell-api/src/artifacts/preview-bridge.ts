export const PREVIEW_BRIDGE_MARKER = "data-shell-preview-bridge";

const bridgeScript = `<script ${PREVIEW_BRIDGE_MARKER}>
(() => {
  const studioOrigins = __STUDIO_ORIGINS__;
  let frame = 0;
  let dismissComments = false;
  const dismiss = event => {
    if (!dismissComments) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.parent.postMessage("shell-preview:dismiss-comments", "*");
  };
  // Consume the tap, leaving native wheel and touch scrolling intact.
  window.addEventListener("click", dismiss, true);
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing) dismiss(event);
  }, true);
  // Hit-test the top of the rendered page instead of scanning the whole DOM
  // on every scroll. Ignore full-screen backgrounds and narrow floating tools.
  const topInset = scrollY => {
    if (!scrollY || window.parent === window) return 0;
    const x = window.innerWidth / 2;
    let edge = 0;
    for (let i = 0; i < 4; i++) {
      const before = edge;
      for (const element of document.elementsFromPoint(x, edge + 1)) {
        const style = window.getComputedStyle(element);
        if (style.position !== "fixed" && style.position !== "sticky") continue;
        if (style.opacity === "0") continue;
        const rect = element.getBoundingClientRect();
        if (rect.width < x || rect.bottom > window.innerHeight / 2) continue;
        edge = Math.max(edge, Math.ceil(rect.bottom));
      }
      if (edge === before) break;
    }
    return edge;
  };
  const send = () => {
    frame = 0;
    const root = document.documentElement;
    const body = document.body;
    const scrollY = Math.max(0, window.scrollY || root.scrollTop || 0);
    window.parent.postMessage({
      type: "shell-preview:metrics",
      dismissComments,
      scrollX: window.scrollX || root.scrollLeft || 0,
      scrollY,
      topInset: topInset(scrollY),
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
  const selectorFor = element => {
    const path = [];
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (node.id) {
        path.unshift("#" + CSS.escape(node.id));
        break;
      }
      const tag = node.localName;
      const siblings = Array.from(node.parentElement.children).filter(child => child.localName === tag);
      const index = siblings.length > 1 ? ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")" : "";
      const name = node.classList[0];
      path.unshift(tag + (name ? "." + CSS.escape(name) : "") + index);
      if (path.length === 8) break;
    }
    const selector = path.join(" > ");
    return selector.length <= 500 ? selector : undefined;
  };
  const targetAt = ({x, y}) => {
    if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) return {};
    const hit = document.elementFromPoint(window.innerWidth * x / 100, window.innerHeight * y / 100);
    const privateFields = "input,textarea,select,[contenteditable]";
    if (!hit || hit.matches("html,body") || hit.closest(privateFields)) return {};
    // An emphasized word in a sentence should carry the sentence with it.
    const block = hit.closest("p,h1,h2,h3,h4,h5,h6,button,a,figcaption,blockquote,[role=heading]");
    const element = block || hit;
    const selector = selectorFor(element);
    if (element.querySelector(privateFields)) return {selector};
    if (!block && element.querySelector("p,h1,h2,h3,h4,h5,h6,section,article,div,ul,ol,table")) return {selector};
    const label = element.innerText || element.getAttribute("alt") || element.getAttribute("aria-label") || "";
    const text = label.replace(/\\s+/g, " ").trim().slice(0, 500);
    return {selector, text: text || undefined};
  };
  window.addEventListener("scroll", schedule, true);
  window.addEventListener("resize", schedule);
  window.addEventListener("load", schedule);
  document.addEventListener("DOMContentLoaded", schedule);
  window.addEventListener("message", event => {
    if (event.source !== window.parent || window.parent === window) return;
    if (event.data?.type === "shell-preview:target" && studioOrigins.includes(event.origin)) {
      const port = event.ports[0];
      if (port) {
        port.postMessage(targetAt(event.data));
        port.close();
      }
      return;
    }
    if (event.data === "shell-preview:request") schedule();
    if (event.data?.type !== "shell-preview:comments") return;
    dismissComments = event.data.active === true;
    schedule();
  });
  if (window.ResizeObserver && document.documentElement) {
    new ResizeObserver(schedule).observe(document.documentElement);
  }
  schedule();
})();
</script>`;

export const injectPreviewBridge = (
  html: string,
  appOrigin = "https://breezy.zsx.app",
) => {
  if (html.includes(PREVIEW_BRIDGE_MARKER)) return html;
  const origins = appOrigin
    .split(",")
    .map(origin => origin.trim().replace(/\/+$/, ""));
  const script = bridgeScript.replace("__STUDIO_ORIGINS__", () =>
    JSON.stringify(origins).replaceAll("<", "\\u003c"),
  );
  const closing = html.search(/<\/body\s*>/i);
  if (closing === -1) return `${html}${script}`;
  return `${html.slice(0, closing)}${script}${html.slice(closing)}`;
};
