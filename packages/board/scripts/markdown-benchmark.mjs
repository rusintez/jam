import { performance } from "node:perf_hooks";
import { marked } from "marked";
import MarkdownIt from "markdown-it";

const sample = `# Kitchen sink

A **bold** note with *italic*, ~~strike~~, \`inline code\`, and a [link](https://example.com).

- item one
- item two
  - nested
- item three

> A quote that spans one line.

| A | B |
|---|---|
| 1 | 2 |

\`\`\`ts
const x: number = 1;
console.log(x);
\`\`\`

![alt](/api/assets/doc/a)
`;

const rounds = 400;
const benchmark = (name, fn) => {
  for (let index = 0; index < 20; index += 1) fn(sample);
  const start = performance.now();
  for (let index = 0; index < rounds; index += 1) fn(sample);
  const elapsed = performance.now() - start;
  const bytes = Buffer.byteLength(sample) * rounds;
  return {
    name,
    totalMs: Number(elapsed.toFixed(1)),
    opsPerSec: Math.round((rounds / elapsed) * 1000),
    mbPerSec: Number((bytes / 1024 / 1024 / (elapsed / 1000)).toFixed(1)),
  };
};

marked.setOptions({ gfm: true, breaks: true });
const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
const rows = [
  benchmark("marked 18", value => marked.parse(value, { async: false })),
  benchmark("markdown-it 15", value => md.render(value)),
];
console.table(rows);
