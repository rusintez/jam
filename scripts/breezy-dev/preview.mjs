#!/usr/bin/env node
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  childEnv,
  devPaths,
  exec,
  gitRoot,
  loadSecrets,
  parseArgs,
  parseDotEnv,
  PREVIEW_CONFIG,
  primaryWorktree,
  readTask,
  writePrivateFile,
} from "./shared.mjs";

const baseSecretKeys = [
  "SESSION_SECRET",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
];
const aiSecretKeys = ["DEEPSEEK_API_KEY", "DEEPSEEK_MODEL"];

const previewSecrets = worktree => {
  const file = join(worktree, "packages", "shell-api", ".dev.vars");
  const vars = parseDotEnv(readFileSync(file, "utf8"));
  if (!vars.SESSION_SECRET) {
    throw new Error("Missing SESSION_SECRET in packages/shell-api/.dev.vars");
  }
  const keys =
    process.env.BREEZY_PREVIEW_AI === "1"
      ? [...baseSecretKeys, ...aiSecretKeys]
      : baseSecretKeys;
  return Object.fromEntries(
    keys.filter(key => vars[key]).map(key => [key, vars[key]]),
  );
};

const deploy = async (worktree, args, env) => {
  if (!args["skip-build"]) {
    await exec("pnpm", ["--filter", "@uikit/shell-ui", "build"], {
      cwd: worktree,
      inherit: true,
      env,
    });
  }
  await exec(
    "pnpm",
    [
      "--filter",
      "@uikit/shell-api",
      "exec",
      "wrangler",
      "deploy",
      "-c",
      PREVIEW_CONFIG,
    ],
    { cwd: worktree, inherit: true, env },
  );
};

const uploadSecrets = async (worktree, secrets, env) => {
  const file = join(worktree, ".breezy-dev", "preview-secrets.json");
  writePrivateFile(file, JSON.stringify(secrets));
  try {
    await exec(
      "pnpm",
      [
        "--filter",
        "@uikit/shell-api",
        "exec",
        "wrangler",
        "secret",
        "bulk",
        file,
        "-c",
        PREVIEW_CONFIG,
      ],
      { cwd: worktree, inherit: true, env },
    );
  } finally {
    rmSync(file, { force: true });
  }
};

const waitForHealth = async url => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await fetch(`${url}/api/health`).catch(() => null);
    if (response?.ok) return true;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return false;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const worktree = await gitRoot(process.cwd());
  const task = readTask(worktree);
  if (!task?.preview?.url) {
    throw new Error(
      "No preview resources in this worktree; run scaffold without --no-preview",
    );
  }
  const mainRoot = await primaryWorktree(worktree);
  const secrets = loadSecrets(devPaths(mainRoot).secretsFile);
  const env = childEnv(secrets);
  await deploy(worktree, args, env);
  await uploadSecrets(worktree, previewSecrets(worktree), env);
  const healthy = await waitForHealth(task.preview.url);
  console.log(`Preview: ${task.preview.url}`);
  if (!healthy) console.warn("Warning: preview health check did not pass yet");
};

main().catch(error => {
  console.error(error.message ?? error);
  process.exit(1);
});
