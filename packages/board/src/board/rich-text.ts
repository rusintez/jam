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

/**
 * Keep only the tags a sticky note can actually render, and no attributes
 * except a safe href on links. Everything else is unwrapped or removed.
 */
export function sanitizeHtml(html: string): string {
  if (typeof document === "undefined") return "";
  const template = document.createElement("template");
  template.innerHTML = html;

  const visit = (parent: ParentNode) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) continue;
      if (node.nodeType !== Node.ELEMENT_NODE) {
        node.remove();
        continue;
      }
      const element = node as HTMLElement;
      if (DROP.has(element.tagName)) {
        element.remove();
        continue;
      }
      if (!ALLOWED.has(element.tagName)) {
        visit(element);
        const fragment = document.createDocumentFragment();
        while (element.firstChild) fragment.appendChild(element.firstChild);
        element.replaceWith(fragment);
        continue;
      }

      if (element.tagName === "PRE") {
        const codes = Array.from(
          element.querySelectorAll(":scope > code"),
        ) as HTMLElement[];
        if (codes.length > 1) {
          const combined = codes.map(code => readCodeText(code)).join("\n");
          codes[0].textContent = combined;
          codes.slice(1).forEach(code => code.remove());
        }
      }
      const href =
        element.tagName === "A" ? element.getAttribute("href") : null;
      const codeClass =
        element.tagName === "CODE"
          ? /(?:^|\s)language-([\w+#-]+)/i.exec(
              element.getAttribute("class") ?? "",
            )?.[1]
          : null;
      const imageSource =
        element.tagName === "IMG" ? element.getAttribute("src") : null;
      const imageAlt =
        element.tagName === "IMG" ? element.getAttribute("alt") : null;
      const imageIcon =
        element.tagName === "IMG" &&
        element.getAttribute("data-icon") === "true";
      const inputType =
        element.tagName === "INPUT" ? element.getAttribute("type") : null;
      const inputChecked =
        element.tagName === "INPUT" && element.hasAttribute("checked");
      for (const attribute of Array.from(element.attributes)) {
        element.removeAttribute(attribute.name);
      }
      if (element.tagName === "INPUT") {
        if (inputType !== "checkbox") {
          element.remove();
          continue;
        }
        element.setAttribute("type", "checkbox");
        element.setAttribute("disabled", "");
        if (inputChecked) element.setAttribute("checked", "");
        continue;
      }
      if (element.tagName === "A") {
        const safe = href?.trim() ?? "";
        if (/^(https?:|mailto:)/i.test(safe)) {
          element.setAttribute("href", safe);
          element.setAttribute("target", "_blank");
          element.setAttribute("rel", "noreferrer noopener");
        }
      } else if (
        element.tagName === "CODE" &&
        element.parentElement?.tagName === "PRE"
      ) {
        element.textContent = readCodeText(element);
        if (codeClass) {
          element.setAttribute("class", `language-${codeClass.toLowerCase()}`);
        }
      } else if (element.tagName === "CODE" && codeClass) {
        element.setAttribute("class", `language-${codeClass.toLowerCase()}`);
      } else if (element.tagName === "IMG") {
        const safe = imageSource?.trim() ?? "";
        if (
          /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(
            safe,
          ) ||
          /^\/api\/assets\/[^/]+\/[^/]+$/.test(safe)
        ) {
          element.setAttribute("src", safe);
          element.setAttribute("alt", imageAlt ?? "");
          element.setAttribute("loading", "lazy");
          if (imageIcon) element.setAttribute("data-icon", "true");
        } else {
          element.remove();
          continue;
        }
      }
      visit(element);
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
