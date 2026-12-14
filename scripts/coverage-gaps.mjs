import { readFile } from "node:fs/promises";
import { relative } from "node:path";

const file = "packages/board/coverage/coverage-final.json";
const coverage = JSON.parse(await readFile(file, "utf8"));
const root = process.cwd();
const rows = [];

for (const [path, data] of Object.entries(coverage)) {
  const statements = data.s ?? {};
  const branches = data.b ?? {};
  const missingStatements = Object.entries(statements)
    .filter(([, hits]) => Number(hits) === 0)
    .map(([id]) => data.statementMap[id]?.start?.line)
    .filter(line => line !== undefined);
  const missingBranches = Object.entries(branches)
    .filter(([, hits]) => hits.some(count => Number(count) === 0))
    .map(([id]) => data.branchMap[id]?.loc?.start?.line)
    .filter(line => line !== undefined);
  if (!missingStatements.length && !missingBranches.length) continue;
  rows.push({
    path: relative(root, path),
    statements: [...new Set(missingStatements)].toSorted((a, b) => a - b),
    branches: [...new Set(missingBranches)].toSorted((a, b) => a - b),
  });
}

rows.sort((a, b) => b.statements.length - a.statements.length);
console.log("# Uncovered locations\n");
for (const row of rows) {
  console.log(`## ${row.path}\n`);
  console.log(`- statements: ${row.statements.join(", ") || "none"}`);
  console.log(`- branches: ${row.branches.join(", ") || "none"}\n`);
}
console.log(`Files with gaps: ${rows.length}`);
