import { readCodeText } from "./code-text";

export type CodeLanguage =
  | "auto"
  | "javascript"
  | "typescript"
  | "markup"
  | "css"
  | "json"
  | "python"
  | "bash"
  | "sql"
  | "plain";

export const CODE_LANGUAGES: { value: CodeLanguage; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "markup", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "python", label: "Python" },
  { value: "bash", label: "Bash" },
  { value: "sql", label: "SQL" },
  { value: "plain", label: "Plain text" },
];

const ALIASES: Record<string, CodeLanguage> = {
  js: "javascript",
  javascript: "javascript",
  ts: "typescript",
  typescript: "typescript",
  html: "markup",
  markup: "markup",
  xml: "markup",
  css: "css",
  json: "json",
  py: "python",
  python: "python",
  sh: "bash",
  shell: "bash",
  bash: "bash",
  sql: "sql",
  text: "plain",
  plain: "plain",
};

export function normalizeLanguage(value: string | null | undefined) {
  return ALIASES[(value ?? "").toLowerCase()] ?? null;
}

type Highlighter = typeof import("./code-highlight");

let highlighter: Highlighter | null = null;
let highlighterLoading: Promise<Highlighter> | null = null;
let highlighterRevision = 0;
const highlighterListeners = new Set<() => void>();

export const loadCodeHighlighter = () => {
  highlighterLoading ??= import("./code-highlight")
    .then(module => {
      highlighter = module;
      highlighterRevision += 1;
      highlighterListeners.forEach(listener => listener());
      return module;
    })
    .catch(() => {
      highlighterLoading = null;
      throw new Error("Could not load syntax highlighting");
    });
  return highlighterLoading;
};

export const getCodeHighlighterRevision = () => highlighterRevision;

export const subscribeCodeHighlighter = (
  listener: () => void,
  enabled: boolean,
) => {
  if (enabled) void loadCodeHighlighter().catch(() => undefined);
  highlighterListeners.add(listener);
  return () => highlighterListeners.delete(listener);
};

export function detectLanguage(code: string): CodeLanguage {
  const trimmed = code.trim();
  if (!trimmed) return "plain";
  if (
    (trimmed.startsWith("{") || trimmed.startsWith("[")) &&
    (() => {
      try {
        JSON.parse(trimmed);
        return true;
      } catch {
        return false;
      }
    })()
  ) {
    return "json";
  }
  if (/<\/?[a-z][\s\S]*>/i.test(trimmed)) return "markup";
  if (/^#{1,6}\s|^\s*[-*]\s|^\s*\d+\.\s/m.test(trimmed)) return "plain";
  if (
    /^\s*(def |class |from |import )/m.test(trimmed) &&
    /:\s*$/m.test(trimmed)
  ) {
    return "python";
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|WITH)\b/im.test(trimmed)) {
    return "sql";
  }
  if (/^(#!\/|echo\s|\$\{|\w+=\S+$)/m.test(trimmed)) return "bash";
  if (/[.#][\w-]+\s*\{[^}]*:[^}]*\}/.test(trimmed)) return "css";
  if (/\b(interface|type)\s+\w+|:\s*(string|number|boolean)\b/.test(trimmed)) {
    return "typescript";
  }
  if (
    /\b(const|let|var|function|class|import|export|return|if|for|while)\b/.test(
      trimmed,
    ) ||
    /=>/.test(trimmed)
  ) {
    return "javascript";
  }
  return "plain";
}

export function languageFromClass(className: string | null | undefined) {
  const match = /(?:^|\s)language-([\w+#-]+)/.exec(className ?? "");
  return match ? normalizeLanguage(match[1]) : null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function highlightCode(code: string, language: CodeLanguage) {
  if (language === "plain" || language === "auto") return escapeHtml(code);
  if (!highlighter) {
    void loadCodeHighlighter().catch(() => undefined);
    return escapeHtml(code);
  }
  return highlighter.highlight(code, language) ?? escapeHtml(code);
}

/**
 * Stored rich text keeps raw code blocks. Highlight them at display time so
 * the editor continues to edit plain code.
 */
export function highlightRichHtml(
  html: string | undefined,
  revision = highlighterRevision,
) {
  if (!html || typeof document === "undefined") return html ?? "";
  const template = document.createElement("template");
  template.innerHTML = html;
  const pres = Array.from(template.content.querySelectorAll("pre"));
  if (!pres.length) return html;
  for (const pre of pres) {
    const codes = Array.from(
      pre.querySelectorAll(":scope > code"),
    ) as HTMLElement[];
    if (!codes.length) continue;
    const block = codes[0];
    if (codes.length > 1) {
      block.textContent = codes.map(code => readCodeText(code)).join("\n");
      codes.slice(1).forEach(code => code.remove());
    }
    const className = block.getAttribute("class") ?? "";
    const requested = languageFromClass(className);
    const code = readCodeText(block);
    const language =
      requested && requested !== "auto" ? requested : detectLanguage(code);
    block.setAttribute("class", `language-${language}`);
    pre.classList.add("board-code-block");
    const gutter = document.createElement("span");
    gutter.className = "board-code-lines";
    gutter.setAttribute("aria-hidden", "true");
    const lineCount = code ? code.split(/\r?\n/).length : 1;
    gutter.textContent = Array.from({ length: lineCount }, (_, index) =>
      String(index + 1),
    ).join("\n");
    pre.prepend(gutter);
    if (revision === highlighterRevision) {
      block.innerHTML = highlightCode(code, language);
    }
  }
  return template.innerHTML;
}

export function currentCodeElement(): HTMLElement | null {
  if (typeof window === "undefined") return null;
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!node) return null;
  const element =
    node.nodeType === Node.TEXT_NODE
      ? node.parentElement
      : (node as HTMLElement);
  return element?.closest("pre code") ?? null;
}
