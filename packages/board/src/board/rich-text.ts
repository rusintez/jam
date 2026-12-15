import { readCodeText } from "./code-text";

const ALLOWED = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "BR",
  "DIV",
  "P",
  "UL",
  "OL",
  "LI",
  "A",
  "PRE",
  "CODE",
  "IMG",
  "INPUT",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "HR",
  "DEL",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TH",
  "TD",
]);

const DROP = new Set([
  "SCRIPT",
  "STYLE",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "SVG",
  "MATH",
  "FORM",
  "TEXTAREA",
  "BUTTON",
  "VIDEO",
  "AUDIO",
]);

const FORMATTING_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "UL",
  "OL",
  "LI",
  "A",
  "PRE",
  "CODE",
  "IMG",
  "INPUT",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "HR",
  "DEL",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TH",
  "TD",
]);

type IElementMeta = {
  href: string | null;
  codeClass: string | null;
  imageSource: string | null;
  imageAlt: string | null;
  imageIcon: boolean;
  inputType: string | null;
  inputChecked: boolean;
};

const attributeFor = (element: HTMLElement, name: string) =>
  element.getAttribute(name);

const codeClassFor = (element: HTMLElement) => {
  if (element.tagName !== "CODE") return null;
  return (
    /(?:^|\s)language-([\w+#-]+)/i.exec(
      attributeFor(element, "class") ?? "",
    )?.[1] ?? null
  );
};

const readElementMeta = (element: HTMLElement): IElementMeta => ({
  href: element.tagName === "A" ? attributeFor(element, "href") : null,
  codeClass: codeClassFor(element),
  imageSource: element.tagName === "IMG" ? attributeFor(element, "src") : null,
  imageAlt: element.tagName === "IMG" ? attributeFor(element, "alt") : null,
  imageIcon:
    element.tagName === "IMG" && attributeFor(element, "data-icon") === "true",
  inputType: element.tagName === "INPUT" ? attributeFor(element, "type") : null,
  inputChecked: element.tagName === "INPUT" && element.hasAttribute("checked"),
});

const clearAttributes = (element: HTMLElement) => {
  for (const attribute of Array.from(element.attributes)) {
    element.removeAttribute(attribute.name);
  }
};

const combinePreCodes = (element: HTMLElement) => {
  const codes = Array.from(
    element.querySelectorAll(":scope > code"),
  ) as HTMLElement[];
  if (codes.length <= 1) return;
  codes[0].textContent = codes.map(code => readCodeText(code)).join("\n");
  codes.slice(1).forEach(code => code.remove());
};

const unwrapElement = (element: HTMLElement) => {
  const fragment = document.createDocumentFragment();
  while (element.firstChild) fragment.appendChild(element.firstChild);
  element.replaceWith(fragment);
};

const keepCheckbox = (element: HTMLElement, meta: IElementMeta) => {
  if (meta.inputType !== "checkbox") {
    element.remove();
    return;
  }
  element.setAttribute("type", "checkbox");
  if (meta.inputChecked) element.setAttribute("checked", "");
};

const safeLink = (href: string | null) => {
  const candidate = href?.trim() ?? "";
  return /^(https?:|mailto:)/i.test(candidate) ? candidate : null;
};

const keepLink = (element: HTMLElement, href: string | null) => {
  const safe = safeLink(href);
  if (!safe) return;
  element.setAttribute("href", safe);
  element.setAttribute("target", "_blank");
  element.setAttribute("rel", "noreferrer noopener");
};

const keepCode = (element: HTMLElement, codeClass: string | null) => {
  if (element.parentElement?.tagName === "PRE") {
    element.textContent = readCodeText(element);
  }
  if (codeClass) {
    element.setAttribute("class", `language-${codeClass.toLowerCase()}`);
  }
};

const validImageSource = (source: string) =>
  /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(
    source,
  ) || /^\/api\/assets\/[^/]+\/[^/]+$/.test(source);

const keepImage = (element: HTMLElement, meta: IElementMeta) => {
  const safe = meta.imageSource?.trim() ?? "";
  if (!validImageSource(safe)) {
    element.remove();
    return false;
  }
  element.setAttribute("src", safe);
  element.setAttribute("alt", meta.imageAlt ?? "");
  element.setAttribute("loading", "lazy");
  if (meta.imageIcon) element.setAttribute("data-icon", "true");
  return true;
};

const sanitizeTag = (element: HTMLElement, meta: IElementMeta) => {
  if (element.tagName === "A") {
    keepLink(element, meta.href);
    return true;
  }
  if (element.tagName === "CODE") {
    keepCode(element, meta.codeClass);
    return true;
  }
  if (element.tagName === "IMG") return keepImage(element, meta);
  return true;
};

type IHtmlVisitor = (parent: ParentNode) => void;

const sanitizeElement = (element: HTMLElement, visit: IHtmlVisitor) => {
  if (DROP.has(element.tagName)) {
    element.remove();
    return;
  }
  if (!ALLOWED.has(element.tagName)) {
    visit(element);
    unwrapElement(element);
    return;
  }
  if (element.tagName === "PRE") combinePreCodes(element);
  const meta = readElementMeta(element);
  clearAttributes(element);
  if (element.tagName === "INPUT") {
    keepCheckbox(element, meta);
    return;
  }
  if (sanitizeTag(element, meta)) visit(element);
};

/**
 * Keep only the tags a sticky note can actually render, and no attributes
 * except a safe href on links. Everything else is unwrapped or removed.
 */
export function sanitizeHtml(html: string): string {
  if (typeof document === "undefined") return "";
  const template = document.createElement("template");
  template.innerHTML = html;

  const visit: IHtmlVisitor = parent => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) continue;
      if (node.nodeType !== Node.ELEMENT_NODE) {
        node.remove();
        continue;
      }
      sanitizeElement(node as HTMLElement, visit);
    }
  };

  visit(template.content);
  return template.innerHTML;
}

/** True when the HTML has something beyond line breaks. */
export function hasFormatting(html: string): boolean {
  if (!html) return false;
  const template = document.createElement("template");
  template.innerHTML = html;
  let found = false;
  const visit = (parent: ParentNode) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const element = node as HTMLElement;
      if (FORMATTING_TAGS.has(element.tagName)) {
        found = true;
        return;
      }
      visit(element);
      if (found) return;
    }
  };
  visit(template.content);
  return found;
}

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
