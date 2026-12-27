#!/usr/bin/env node
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  cloudflareAuth,
  deleteGithubBranch,
  deletePreviewCloud,
  detectRemote,
  devPaths,
  git,
  gitRoot,
  loadSecrets,
  parseArgs,
  previewNames,
  primaryWorktree,
  readTask,
  validateSlug,
} from "./shared.mjs";

const slugFrom = raw =>
  validateSlug(String(raw ?? "").replace(/^breezy\//, ""));

const slugArg = args => slugFrom(args.slug ?? args._[0]);

const taskFromPath = dir => {
  if (!existsSync(dir)) return null;
  return readTask(dir);
};

const resolveLocalTask = (cwdRoot, paths, args) => {
  const task = readTask(cwdRoot);
  const slug = task ? task.slug : slugArg(args);
  const guess = task ? task.worktree : join(paths.worktreesDir, slug);
  const resolved = task ?? taskFromPath(guess);
  const worktree = resolved ? resolved.worktree : guess;
  return { task: resolved, slug, worktree };
};

const localContext = async args => {
  const cwdRoot = await gitRoot(process.cwd());
  const mainRoot = await primaryWorktree(cwdRoot);
  const paths = devPaths(mainRoot);
  return {
    ...resolveLocalTask(cwdRoot, paths, args),
    ci: false,
    mainRoot,
    paths,
  };
};

const contextOf = async args => {
  if (!args.ci) return localContext(args);
  const slug = slugArg(args);
  return {
    slug,
    ci: true,
    task: null,
    mainRoot: null,
    paths: null,
    worktree: null,
  };
};

const branchOf = ctx => ctx.task?.branch ?? `breezy/${ctx.slug}`;

const targetOf = (task, slug) =>
  task?.preview
    ? { worker: task.preview.worker, d1: task.preview.d1 }
    : previewNames(slug);

const windCloud = async (ctx, args) => {
  if (args["no-cloud"]) return;
  const cloud = ctx.ci || !ctx.task ? true : ctx.task.preview?.cloud === true;
  if (!cloud) return;
  const secrets = ctx.paths ? loadSecrets(ctx.paths.secretsFile) : {};
  const auth = cloudflareAuth(secrets);
  await deletePreviewCloud(auth, targetOf(ctx.task, ctx.slug), {
    dryRun: args["dry-run"] === true,
  });
};

const deleteGitRemoteBranch = async (ctx, branch) => {
  const remote = ctx.task?.remote ?? (await detectRemote(ctx.mainRoot));
  const result = await git(ctx.mainRoot, ["push", remote, "--delete", branch], {
    allowFail: true,
  });
  if (result.code === 0) console.log(`Deleted remote branch ${branch}`);
  else console.warn(`Warning: could not delete remote branch ${branch}`);
};

const windRemoteBranch = async (ctx, args) => {
  if (!args["delete-remote-branch"]) return;
  const branch = branchOf(ctx);
  if (args["dry-run"]) {
    console.log(`[dry-run] delete remote branch ${branch}`);
    return;
  }
  if (ctx.ci) {
    await deleteGithubBranch(branch);
    return;
  }
  if (ctx.mainRoot) await deleteGitRemoteBranch(ctx, branch);
};

const removeWorktree = async (ctx, args) => {
  if (!ctx.worktree || !existsSync(ctx.worktree)) return;
  if (args["dry-run"]) {
    console.log(`[dry-run] remove worktree ${ctx.worktree}`);
    return;
  }
  process.chdir(ctx.mainRoot);
  await git(ctx.mainRoot, ["worktree", "remove", "--force", ctx.worktree], {
    allowFail: true,
  });
  await git(ctx.mainRoot, ["worktree", "prune"], { allowFail: true });
  console.log(`Removed worktree ${ctx.worktree}`);
};

const deleteLocalBranch = async (ctx, args) => {
  const branch = branchOf(ctx);
  if (args["dry-run"]) {
    console.log(`[dry-run] delete local branch ${branch}`);
    return;
  }
  const result = await git(ctx.mainRoot, ["branch", "-D", branch], {
    allowFail: true,
  });
  if (result.code === 0) console.log(`Deleted local branch ${branch}`);
};

const windLocal = async (ctx, args) => {
  if (ctx.ci || args["keep-worktree"]) return;
  await removeWorktree(ctx, args);
  await deleteLocalBranch(ctx, args);
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const ctx = await contextOf(args);
  await windCloud(ctx, args);
  await windRemoteBranch(ctx, args);
  await windLocal(ctx, args);
};

main().catch(error => {
  console.error(error.message ?? error);
  process.exit(1);
});
