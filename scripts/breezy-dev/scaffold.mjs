#!/usr/bin/env node
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  allocateSlot,
  childEnv,
  cloudflareAuth,
  deletePreviewCloud,
  detectRemote,
  devPaths,
  ensureD1,
  ensurePreviewBucket,
  exec,
  git,
  gitRoot,
  loadSecrets,
  parseArgs,
  PREVIEW_CONFIG,
  previewNames,
  primaryWorktree,
  renderPreviewConfig,
  validateSlug,
  withLock,
  workerSubdomain,
  writeTask,
  writeWorktreeEnv,
} from "./shared.mjs";

const fetchBase = async (mainRoot, remote, noFetch) => {
  if (noFetch) return;
  const result = await git(mainRoot, ["fetch", remote, "--prune", "--quiet"], {
    allowFail: true,
  });
  if (result.code !== 0) {
    console.warn(
      `Warning: could not fetch ${remote}; using the local base ref`,
    );
  }
};

const createWorktree = async (args, slug, mainRoot, paths) => {
  const remote = args.remote ?? (await detectRemote(mainRoot));
  const base = args.base ?? `${remote}/main`;
  await fetchBase(mainRoot, remote, args["no-fetch"]);
  const branch = args.branch ?? `breezy/${slug}`;
  return withLock(paths.worktreesDir, async () => {
    const worktree = join(paths.worktreesDir, slug);
    if (existsSync(worktree)) {
      throw new Error(`Worktree already exists: ${worktree}`);
    }
    const exists = await git(
      mainRoot,
      ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`],
      { allowFail: true },
    );
    if (exists.code === 0) throw new Error(`Branch already exists: ${branch}`);
    const slot = allocateSlot(paths.worktreesDir);
    await git(mainRoot, ["worktree", "add", "-b", branch, worktree, base], {
      inherit: false,
    });
    return { worktree, branch, base, remote, slot };
  });
};

const setupPreview = async (task, auth) => {
  const subdomain = await workerSubdomain(auth);
  const databaseId = await ensureD1(auth, task.preview.d1);
  await ensurePreviewBucket(auth);
  task.preview.url = `https://${task.preview.worker}.${subdomain}.workers.dev`;
  task.preview.databaseId = databaseId;
  task.preview.cloud = true;
  const config = renderPreviewConfig(task.worktree, task, databaseId);
  const configPath = join(
    task.worktree,
    "packages",
    "shell-api",
    PREVIEW_CONFIG,
  );
  writeFileSync(configPath, config);
};

const migratePreview = async (task, env) =>
  exec(
    "bun",
    [
      "x",
      "wrangler",
      "d1",
      "migrations",
      "apply",
      task.preview.d1,
      "--remote",
      "-c",
      PREVIEW_CONFIG,
    ],
    {
      cwd: join(task.worktree, "packages", "shell-api"),
      inherit: true,
      env,
    },
  );

const rollbackPreview = async (task, auth) => {
  if (!auth) return;
  await deletePreviewCloud(
    auth,
    { worker: null, d1: previewNames(task.slug).d1 },
    { log: console.warn },
  );
};

const prepareTask = (args, created) => {
  const ports = {
    api: 8788 + created.slot * 10,
    ui: 5175 + created.slot * 10,
  };
  const preview = args["no-preview"]
    ? null
    : { ...previewNames(created.slug), url: null, cloud: false };
  return {
    slug: created.slug,
    branch: created.branch,
    base: created.base,
    remote: created.remote,
    issue: args.issue ?? null,
    owner: args.owner ?? null,
    slot: created.slot,
    createdAt: new Date().toISOString(),
    worktree: created.worktree,
    ports,
    urls: {
      api: `http://127.0.0.1:${ports.api}`,
      ui: `http://localhost:${ports.ui}`,
    },
    preview,
  };
};

const installLocal = async (task, args, env) => {
  if (!args["no-install"]) {
    await exec("bun", ["install", "--frozen-lockfile"], {
      cwd: task.worktree,
      inherit: true,
      env,
    });
  }
  if (!args["no-install"] && !args["no-migrate"]) {
    await exec(
      "bun",
      ["run", "--filter", "@uikit/shell-api", "db:migrate:local"],
      {
        cwd: task.worktree,
        inherit: true,
        env,
      },
    );
  }
};

const finishPreview = async (task, args, auth, env) => {
  if (!task.preview) return;
  try {
    await setupPreview(task, auth);
    if (!args["no-install"] && !args["no-migrate"]) {
      await migratePreview(task, env);
    }
  } catch (error) {
    await rollbackPreview(task, auth);
    throw error;
  }
};

const printSummary = (task, args) => {
  console.log(`\nWorktree: ${task.worktree}`);
  console.log(`Branch:   ${task.branch} (from ${task.base})`);
  console.log(`Ports:    API ${task.ports.api}, UI ${task.ports.ui}`);
  if (task.preview?.url) {
    console.log(`Preview:  ${task.preview.url}`);
    console.log("Deploy preview: bun run breezy:preview");
  }
  const steps = [
    `cd ${task.worktree}`,
    "source .breezy-dev/env.sh",
    "bun run --filter @uikit/shell-api db:migrate:local  # if skipped",
    "bun run verify",
  ];
  if (task.preview) steps.push("bun run breezy:preview");
  if (!args["no-preview"]) {
    steps.push(`bun run breezy:winddown ${task.slug}`);
  } else {
    steps.push(`bun run breezy:winddown --slug ${task.slug} --no-cloud`);
  }
  console.log(`\nNext:\n  ${steps.join("\n  ")}`);
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const slug = validateSlug(args._[0] ?? args.slug);
  const cwdRoot = await gitRoot(process.cwd());
  const mainRoot = await primaryWorktree(cwdRoot);
  const paths = devPaths(mainRoot);
  const secrets = loadSecrets(paths.secretsFile);
  const env = childEnv(secrets);
  const previewAuth = args["no-preview"] ? null : cloudflareAuth(secrets);
  const created = {
    ...(await createWorktree(args, slug, mainRoot, paths)),
    slug,
  };
  const task = prepareTask(args, created);
  writeTask(task.worktree, task);
  writeWorktreeEnv(task.worktree, task, paths, secrets);
  try {
    await installLocal(task, args, env);
    await finishPreview(task, args, previewAuth, env);
  } catch (error) {
    console.error(`\nScaffold failed: ${error.message}`);
    console.error(
      `Worktree kept at ${task.worktree}. Clean up with: bun run breezy:winddown ${slug}`,
    );
    throw error;
  }
  writeTask(task.worktree, task);
  writeWorktreeEnv(task.worktree, task, paths, secrets);
  printSummary(task, args);
};

main().catch(error => {
  console.error(error.message ?? error);
  process.exit(1);
});
