import { Marked } from "marked";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, character => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });

const renderer = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
  },
});

export const renderMarkdownFragment = (markdown: string): string =>
  String(renderer.parse(markdown, { async: false }));

const DOCUMENT_STYLE = `
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: clamp(24px, 5vw, 56px) clamp(20px, 5vw, 48px);
  background: #ffffff;
  color: #18181b;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 16px;
  line-height: 1.65;
}
main { max-width: 760px; margin: 0 auto; }
h1, h2, h3, h4, h5, h6 { margin: 1.5em 0 0.6em; line-height: 1.25; }
h1 { font-size: 2em; }
h2 { font-size: 1.5em; }
h3 { font-size: 1.25em; }
p, ul, ol, blockquote, pre, table { margin: 0 0 1em; }
a { color: #2563eb; text-underline-offset: 2px; }
code {
  padding: 0.15em 0.35em;
  border-radius: 4px;
  background: #f4f4f5;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9em;
}
pre {
  overflow-x: auto;
  padding: 14px 16px;
  border-radius: 10px;
  background: #f4f4f5;
}
pre code { padding: 0; background: transparent; }
blockquote {
  margin-left: 0;
  padding-left: 16px;
  border-left: 3px solid #d4d4d8;
  color: #52525b;
}
table { width: 100%; border-collapse: collapse; }
th, td { padding: 8px 10px; border: 1px solid #e4e4e7; text-align: left; }
th { background: #fafafa; }
img { max-width: 100%; height: auto; }
hr { border: 0; border-top: 1px solid #e4e4e7; }
@media (prefers-color-scheme: dark) {
  body { background: #18181b; color: #f4f4f5; }
  a { color: #93c5fd; }
  code, pre { background: #27272a; }
  blockquote { border-color: #52525b; color: #a1a1aa; }
  th, td { border-color: #3f3f46; }
  th { background: #27272a; }
  hr { border-color: #3f3f46; }
}
`;

export const renderMarkdownDocument = (title: string, markdown: string) =>
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${DOCUMENT_STYLE}</style>
</head>
<body><main class="shell-markdown-document">${renderMarkdownFragment(markdown)}</main></body>
</html>`;

export const markdownDocumentTitle = (path: string) => {
  const name = path.split("/").pop() || "Document";
  return name.replace(/\.(md|markdown)$/i, "") || "Document";
};
