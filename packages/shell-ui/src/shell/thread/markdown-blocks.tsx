import { PreviewText, StudioLink } from "./StudioLink";
import { studioTargetFromUrl } from "../engine/studio-preview";
import * as React from "react";
import { Button } from "@/components/ui/button";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdownLanguage from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import {
  InlineCitation,
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationSource,
  InlineCitationText,
} from "@/components/ai-elements/inline-citation";
import type { ISource } from "@uikit/shell-api/contracts";
import { CheckIcon, CopyIcon } from "lucide-react";
import { normalizeSourceUrl } from "../engine/sources";
import {
  parseMarkdown,
  type IMarkdownAlign,
  type IMarkdownBlock,
} from "./markdown/parse";

const LANGUAGES = {
  bash,
  cpp,
  csharp,
  css,
  diff,
  dockerfile,
  go,
  java,
  javascript,
  json,
  markdown: markdownLanguage,
  php,
  python,
  ruby,
  rust,
  sql,
  typescript,
  xml,
  yaml,
};

Object.entries(LANGUAGES).forEach(([name, language]) => {
  hljs.registerLanguage(name, language);
});

const LANG_ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  rb: "ruby",
  yml: "yaml",
  md: "markdown",
  html: "xml",
  htm: "xml",
  svg: "xml",
  "c++": "cpp",
  cs: "csharp",
  rs: "rust",
  golang: "go",
  docker: "dockerfile",
  postgres: "sql",
};

const normalizeLanguage = (raw: string) => {
  const value = raw.trim().toLowerCase();
  const mapped = LANG_ALIASES[value] ?? value;
  return hljs.getLanguage(mapped) ? mapped : "";
};

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

type IHighlightedCode = { html: string; label: string };

const highlightCache = new Map<string, IHighlightedCode>();

const rememberHighlight = (key: string, result: IHighlightedCode) => {
  if (highlightCache.size >= 100) {
    const oldest = highlightCache.keys().next().value;
    if (oldest !== undefined) highlightCache.delete(oldest);
  }
  highlightCache.set(key, result);
  return result;
};

const highlightExplicit = (code: string, language: string) => {
  try {
    return {
      html: hljs.highlight(code, { language, ignoreIllegals: true }).value,
      label: language,
    };
  } catch {
    return null;
  }
};

const highlightAuto = (code: string): IHighlightedCode | null => {
  try {
    const auto = hljs.highlightAuto(code);
    return { html: auto.value, label: auto.language ?? "text" };
  } catch {
    return null;
  }
};

const highlightCode = (code: string, rawLang: string): IHighlightedCode => {
  const cacheKey = `${rawLang}\0${code}`;
  const cached = highlightCache.get(cacheKey);
  if (cached) return cached;
  const language = normalizeLanguage(rawLang);
  const explicit = language ? highlightExplicit(code, language) : null;
  if (explicit) return rememberHighlight(cacheKey, explicit);
  const auto = !rawLang && code.length <= 20_000 ? highlightAuto(code) : null;
  if (auto) return rememberHighlight(cacheKey, auto);
  return { html: escapeHtml(code), label: rawLang || "text" };
};

const parseCache = new Map<string, IMarkdownBlock[]>();

const parseMarkdownCached = (markdown: string) => {
  const cached = parseCache.get(markdown);
  if (cached) return cached;
  const blocks = parseMarkdown(markdown);
  if (parseCache.size >= 200) {
    const oldest = parseCache.keys().next().value;
    if (oldest !== undefined) parseCache.delete(oldest);
  }
  parseCache.set(markdown, blocks);
  return blocks;
};

const TOKEN_PATTERN =
  /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;

const safeHref = (raw: string) => {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const EMPTY_SOURCES: ReadonlyMap<string, ISource> = new Map();
const CitationSourcesContext =
  React.createContext<ReadonlyMap<string, ISource>>(EMPTY_SOURCES);

function CitationLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const sources = React.useContext(CitationSourcesContext);
  if (studioTargetFromUrl(href))
    return <StudioLink href={href}>{children}</StudioLink>;
  const source = sources.get(normalizeSourceUrl(href));
  if (!source) {
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <InlineCitation className="ai-inline-citation">
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        title={source.title}
      >
        <InlineCitationText>{children}</InlineCitationText>
      </a>
      <InlineCitationCard>
        <InlineCitationCardTrigger sources={[source.url]} />
        <InlineCitationCardBody>
          <InlineCitationSource
            description={source.snippet}
            title={source.title}
            url={source.url}
          />
        </InlineCitationCardBody>
      </InlineCitationCard>
    </InlineCitation>
  );
}

const linkNode = (part: string, key: string): React.ReactNode | null => {
  const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
  if (!link) return null;
  const href = safeHref(link[2] ?? "");
  if (!href) return null;
  return (
    <CitationLink key={key} href={href}>
      {link[1]?.includes("https://preview.breezy.zsx.app/p/")
        ? link[1]
        : inlineNodes(link[1] ?? href, `${key}-a`)}
    </CitationLink>
  );
};

const wrapInline = (
  pattern: RegExp,
  part: string,
  key: string,
  kind: "strong" | "del" | "code" | "em",
): React.ReactNode | null => {
  const match = pattern.exec(part);
  if (!match) return null;
  const content = match[1] ?? "";
  if (kind === "code") return <code key={key}>{content}</code>;
  if (kind === "strong") {
    return <strong key={key}>{inlineNodes(content, `${key}-b`)}</strong>;
  }
  if (kind === "del") {
    return <del key={key}>{inlineNodes(content, `${key}-s`)}</del>;
  }
  return <em key={key}>{inlineNodes(content, `${key}-i`)}</em>;
};

const tokenNode = (part: string, key: string): React.ReactNode => {
  const strong = wrapInline(/^\*\*([^*]+)\*\*$/, part, key, "strong");
  if (strong) return strong;
  const strike = wrapInline(/^~~([^~]+)~~$/, part, key, "del");
  if (strike) return strike;
  const code = wrapInline(/^`([^`]+)`$/, part, key, "code");
  if (code) return code;
  const italic = wrapInline(/^\*([^*\n]+)\*$/, part, key, "em");
  if (italic) return italic;
  return linkNode(part, key) ?? <PreviewText key={key} text={part} />;
};
const inlineNodes = (text: string, keyPrefix: string): React.ReactNode[] =>
  text
    .split(TOKEN_PATTERN)
    .filter(Boolean)
    .map((part, index) => tokenNode(part, `${keyPrefix}-${index}`));

function InlineText({ text }: { text: string }) {
  return <>{inlineNodes(text, "inline")}</>;
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = React.useState(false);
  const highlighted = React.useMemo(
    () => highlightCode(code, lang),
    [code, lang],
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="shell-md-code">
      <div className="shell-md-code-head">
        <span>{highlighted.label}</span>
        <Button
          className="shell-md-copy"
          aria-label="Copy code"
          title={copied ? "Copied" : "Copy code"}
          onClick={() => void copy()}
        >
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        </Button>
      </div>
      <pre>
        <code
          className={`hljs language-${highlighted.label}`}
          dangerouslySetInnerHTML={{ __html: highlighted.html }}
        />
      </pre>
    </div>
  );
}

type IMermaidState =
  | { status: "loading" }
  | { status: "ready"; svg: string }
  | { status: "error"; error: string };

const useMermaidSvg = (code: string) => {
  const [state, setState] = React.useState<IMermaidState>({
    status: "loading",
  });
  const reactId = React.useId();
  React.useEffect(() => {
    let alive = true;
    const theme =
      document.documentElement.dataset.theme === "light" ? "default" : "dark";
    void import("mermaid")
      .then(async mod => {
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme,
        });
        const id = `shell-mermaid-${reactId.replace(/[^a-zA-Z0-9]/g, "")}-${Date.now()}`;
        const result = await mermaid.render(id, code);
        if (alive) setState({ status: "ready", svg: result.svg });
      })
      .catch(error => {
        if (!alive) return;
        setState({
          status: "error",
          error: error instanceof Error ? error.message : "Diagram failed",
        });
      });
    return () => {
      alive = false;
    };
  }, [code, reactId]);
  return state;
};

function MermaidBlock({ code }: { code: string }) {
  const state = useMermaidSvg(code);
  if (state.status === "loading") {
    return <div className="shell-md-mermaid">Rendering diagram…</div>;
  }
  if (state.status === "error") {
    return (
      <div className="shell-md-mermaid" data-status="error">
        <p>Could not render Mermaid diagram: {state.error}</p>
        <pre>{code}</pre>
      </div>
    );
  }
  return (
    <div
      className="shell-md-mermaid"
      dangerouslySetInnerHTML={{ __html: state.svg }}
    />
  );
}
const alignStyle = (align: IMarkdownAlign): React.CSSProperties => ({
  textAlign: align ?? undefined,
});

function MarkdownTable({
  headers,
  alignments,
  rows,
}: {
  headers: string[];
  alignments: IMarkdownAlign[];
  rows: string[][];
}) {
  return (
    <div className="shell-md-table-wrap">
      <table className="shell-md-table">
        <thead>
          <tr>
            {headers.map((cell, index) => (
              <th key={index} style={alignStyle(alignments[index] ?? null)}>
                <InlineText text={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {headers.map((_, cellIndex) => (
                <td
                  key={cellIndex}
                  style={alignStyle(alignments[cellIndex] ?? null)}
                >
                  <InlineText text={row[cellIndex] ?? ""} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HeadingView({ level, text }: { level: 1 | 2 | 3 | 4; text: string }) {
  if (level === 1)
    return (
      <h2>
        <InlineText text={text} />
      </h2>
    );
  if (level === 2)
    return (
      <h3>
        <InlineText text={text} />
      </h3>
    );
  if (level === 3)
    return (
      <h4>
        <InlineText text={text} />
      </h4>
    );
  return (
    <h5>
      <InlineText text={text} />
    </h5>
  );
}

function TextBlockView({
  block,
}: {
  block: Exclude<IMarkdownBlock, { type: "code" | "table" }>;
}) {
  if (block.type === "heading") {
    return <HeadingView level={block.level} text={block.text} />;
  }
  if (block.type === "bullet") {
    return (
      <p
        className="shell-md-bullet"
        data-checked={block.checked === undefined ? undefined : block.checked}
      >
        <span aria-hidden="true">{block.marker}</span>
        <span className="shell-md-bullet-body">
          <InlineText text={block.text} />
        </span>
      </p>
    );
  }
  if (block.type === "blockquote") {
    return (
      <blockquote className="shell-md-quote">
        <InlineText text={block.text} />
      </blockquote>
    );
  }
  if (block.type === "hr") return <hr className="shell-md-hr" />;
  return (
    <p>
      <InlineText text={block.text} />
    </p>
  );
}

function BlockView({ block }: { block: IMarkdownBlock }) {
  if (block.type === "code") {
    return block.lang === "mermaid" ? (
      <MermaidBlock code={block.code} />
    ) : (
      <CodeBlock code={block.code} lang={block.lang} />
    );
  }
  if (block.type === "table") {
    return (
      <MarkdownTable
        headers={block.headers}
        alignments={block.alignments}
        rows={block.rows}
      />
    );
  }
  return <TextBlockView block={block} />;
}
export function MarkdownBlocks({
  markdown,
  sources,
}: {
  markdown: string;
  sources?: ReadonlyMap<string, ISource>;
}) {
  const blocks = React.useMemo(() => parseMarkdownCached(markdown), [markdown]);
  return (
    <CitationSourcesContext.Provider value={sources ?? EMPTY_SOURCES}>
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </CitationSourcesContext.Provider>
  );
}
