function probe(
  html: string | undefined,
  text: string,
  width?: number,
  fontSize?: number,
): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "board-measure";
  element.style.whiteSpace = width === undefined ? "pre" : "pre-wrap";
  element.style.width = width === undefined ? "max-content" : `${width}px`;
  element.style.maxWidth = "none";
  if (fontSize) element.style.fontSize = `${fontSize}px`;
  if (html) element.innerHTML = html;
  else element.textContent = text;
  document.body.appendChild(element);
  return element;
}

export function measureTextWidth(
  html: string | undefined,
  text: string,
  fontSize?: number,
): number {
  if (typeof document === "undefined") return 40;
  const element = probe(html, text, undefined, fontSize);
  const width = element.getBoundingClientRect().width;
  element.remove();
  return Math.max(40, Math.min(900, Math.ceil(width) + 2));
}

export function measureTextHeight(
  html: string | undefined,
  text: string,
  width: number,
  fontSize?: number,
): number {
  if (typeof document === "undefined") return 24;
  const element = probe(html, text, width, fontSize);
  const height = element.getBoundingClientRect().height;
  element.remove();
  return Math.max(24, Math.ceil(height) + 2);
}
