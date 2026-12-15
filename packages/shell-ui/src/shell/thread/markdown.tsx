import * as React from "react";

const inline = (text: string, keyPrefix: string): React.ReactNode[] => {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={key}>{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
};

const bulletNode = (line: string, index: number): React.ReactNode => {
  const match = /^\s*[-*]\s+(.+)$/.exec(line);
  if (!match) return null;
  return (
    <p className="shell-md-bullet" key={index}>
      <span aria-hidden="true">•</span> {inline(match[1] ?? "", `b-${index}`)}
    </p>
  );
};

const orderedNode = (line: string, index: number): React.ReactNode => {
  const match = /^\s*(\d+)[.)]\s+(.+)$/.exec(line);
  if (!match) return null;
  return (
    <p className="shell-md-bullet" key={index}>
      <span aria-hidden="true">{match[1]}.</span>{" "}
      {inline(match[2] ?? "", `o-${index}`)}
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
