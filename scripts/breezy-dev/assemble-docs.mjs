#!/usr/bin/env node
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const docsPublic = resolve(root, "packages/docs/dist/public");
const uiDist = resolve(root, "packages/shell-ui/dist");

if (!existsSync(resolve(docsPublic, "index.html"))) {
  console.error(
    `Docs build not found at ${docsPublic}; run "bun run --filter @uikit/docs build" first.`,
  );
  process.exit(1);
}
if (!existsSync(resolve(uiDist, "index.html"))) {
  console.error(
    `UI build not found at ${uiDist}; run "bun run --filter @uikit/shell-ui build" first.`,
  );
  process.exit(1);
}

const target = resolve(uiDist, "docs");
rmSync(target, { recursive: true, force: true });
cpSync(docsPublic, target, { recursive: true });
console.log(`Embedded docs into ${target}`);
