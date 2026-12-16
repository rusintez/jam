import * as React from "react";

const TOKEN_PATTERN =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;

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

const linkNode = (part: string, key: string): React.ReactNode | null => {
  const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
  if (!link) return null;
  const href = safeHref(link[2] ?? "");
  if (!href) return null;
  return (
    <a key={key} href={href} target="_blank" rel="noreferrer">
      {inline(link[1] ?? href, `${key}-a`)}
    </a>
  );
};

const tokenNode = (part: string, key: string): React.ReactNode => {
  if (part.startsWith("**") && part.endsWith("**")) {
    return <strong key={key}>{inline(part.slice(2, -2), `${key}-b`)}</strong>;
  }
  if (part.startsWith("`") && part.endsWith("`")) {
    return <code key={key}>{part.slice(1, -1)}</code>;
  }
  return (
    linkNode(part, key) ?? <React.Fragment key={key}>{part}</React.Fragment>
  );
};

const inline = (text: string, keyPrefix: string): React.ReactNode[] =>
  text
    .split(TOKEN_PATTERN)
    .filter(Boolean)
    .map((part, index) => tokenNode(part, `${keyPrefix}-${index}`));

const bulletNode = (line: string, index: number): React.ReactNode => {
  const match = /^\s*[-*]\s+(.+)$/.exec(line);
  if (!match) return null;
  return (
    <p className="shell-md-bullet" key={index}>
      <span aria-hidden="true">•</span>
      <span className="shell-md-bullet-body">
        {inline(match[1] ?? "", `b-${index}`)}
      </span>
    </p>
  );
};

const orderedNode = (line: string, index: number): React.ReactNode => {
  const match = /^\s*(\d+)[.)]\s+(.+)$/.exec(line);
  if (!match) return null;
  return (
    <p className="shell-md-bullet" key={index}>
      <span aria-hidden="true">{match[1]}.</span>
      <span className="shell-md-bullet-body">
        {inline(match[2] ?? "", `o-${index}`)}
      </span>
    </p>
  );
};

const headingNode = (line: string, index: number): React.ReactNode => {
  const match = /^(#{1,3})\s+(.+)$/.exec(line);
  if (!match) return null;
  const text = inline(match[2] ?? "", `h-${index}`);
  const level = match[1]?.length ?? 1;
  if (level === 1) return <h2 key={index}>{text}</h2>;
  return level === 2 ? (
    <h3 key={index}>{text}</h3>
  ) : (
    <h4 key={index}>{text}</h4>
  );
};

const lineNode = (raw: string, index: number): React.ReactNode => {
  const line = raw.trimEnd();
  if (!line.trim()) return null;
  const bullet = bulletNode(line, index);
  if (bullet) return bullet;
  const ordered = orderedNode(line, index);
  if (ordered) return ordered;
  const heading = headingNode(line, index);
  if (heading) return heading;
  return <p key={index}>{inline(line, `p-${index}`)}</p>;
};

export function MarkdownText({ markdown }: { markdown: string }) {
  return (
    <div className="shell-markdown">
      {markdown.split(/\r?\n/).map((line, index) => lineNode(line, index))}
    </div>
  );
}
