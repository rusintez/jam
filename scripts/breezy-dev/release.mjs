#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const repo = process.env.GITHUB_REPOSITORY ?? "brzy-dev/v5";
const command = process.argv[2] ?? "publish";

const sh = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { encoding: "utf8", ...options }).trim();

const ghApi = (method, path, payload) => {
  const args = ["api", "-X", method, path];
  if (payload === undefined) return JSON.parse(sh("gh", args) || "null");
  return JSON.parse(
    sh("gh", [...args, "--input", "-"], {
      input: JSON.stringify(payload),
    }) || "null",
  );
};

const escapeMarkdown = value =>
  value.replace(/[\\`*_[\]<>]/g, match => `\\${match}`);

const formatCommit = line => {
  const [sha, shortSha, subject] = line.split("\x1f");
  const pr = subject.match(/ \(#(\d+)\)$/);
  const text = pr ? subject.slice(0, pr.index) : subject;
  const prLink = pr
    ? ` ([#${pr[1]}](https://github.com/${repo}/pull/${pr[1]}))`
    : "";
  return `- ${escapeMarkdown(text)}${prLink} [\`${shortSha}\`](https://github.com/${repo}/commit/${sha})`;
};

const commitSha = () =>
  process.env.DEPLOY_SHA || sh("git", ["rev-parse", "HEAD"]);

const releaseTag = sha => {
  if (process.env.BREEZY_RELEASE_TAG) return process.env.BREEZY_RELEASE_TAG;
  const date = new Date(sh("git", ["show", "-s", "--format=%cI", sha]))
    .toISOString()
    .slice(0, 10);
  const sequence =
    process.env.BREEZY_RUN_NUMBER ||
    sh("git", ["rev-list", "--count", "--first-parent", sha]);
  return `v${date.replaceAll("-", ".")}.${sequence}`;
};

const setEnv = (key, value) => {
  if (!process.env.GITHUB_ENV) return;
  appendFileSync(process.env.GITHUB_ENV, `${key}=${value}\n`);
};

const writeMeta = (tag, created) => {
  if (!process.env.RELEASE_META_PATH) return;
  writeFileSync(
    process.env.RELEASE_META_PATH,
    JSON.stringify({ tag, created: created === "1" }),
    "utf8",
  );
};

const readMeta = () => {
  if (!process.env.RELEASE_META_PATH) return null;
  try {
    return JSON.parse(readFileSync(process.env.RELEASE_META_PATH, "utf8"));
  } catch {
    return null;
  }
};

const listReleases = () => ghApi("GET", `/repos/${repo}/releases?per_page=100`);

const fallbackNotes = sha => {
  const raw = sh("git", [
    "log",
    "--first-parent",
    "--format=%H%x1f%h%x1f%s%x1e",
    sha,
  ]);
  const lines = raw
    .split("\x1e")
    .map(record => record.trim())
    .filter(Boolean);
  return `## What's Changed\n\n${lines.map(formatCommit).join("\n")}\n`;
};

const generateNotes = (tag, sha, previous) => {
  if (!previous) return fallbackNotes(sha);
  const notes = ghApi("POST", `/repos/${repo}/releases/generate-notes`, {
    tag_name: tag,
    target_commitish: sha,
    previous_tag_name: previous.tag_name,
  });
  return notes.body;
};

const prepareRelease = () => {
  const sha = commitSha();
  const tag = releaseTag(sha);
  const releases = listReleases();
  const existing = releases.find(release => release.tag_name === tag);
  const previous = releases.find(
    release =>
      !release.draft && !release.prerelease && release.tag_name !== tag,
  );
  const body = existing ? existing.body : generateNotes(tag, sha, previous);
  return { sha, tag, existing, previous, body };
};

const preview = () => {
  const { sha, tag, existing, previous, body } = prepareRelease();
  console.log(
    JSON.stringify({
      sha,
      tag,
      existing: existing?.html_url ?? null,
      previous: previous?.tag_name ?? null,
      bodyLength: body.length,
      bodyStart: body.slice(0, 200),
    }),
  );
};

const publish = () => {
  const { sha, tag, existing, body } = prepareRelease();
  if (existing) {
    setEnv("RELEASE_TAG", tag);
    setEnv("RELEASE_CREATED", "0");
    writeMeta(tag, "0");
    console.log(tag);
    return;
  }
  const release = ghApi("POST", `/repos/${repo}/releases`, {
    tag_name: tag,
    target_commitish: sha,
    name: tag,
    body,
    draft: false,
    prerelease: false,
    make_latest: "true",
  });
  setEnv("RELEASE_TAG", tag);
  setEnv("RELEASE_CREATED", "1");
  writeMeta(tag, "1");
  console.log(release.html_url ?? tag);
};

const releaseTarget = () => {
  const meta = readMeta();
  const created = process.env.RELEASE_CREATED ?? (meta?.created ? "1" : "0");
  const tag = process.env.RELEASE_TAG ?? meta?.tag;
  if (created !== "1") return null;
  return tag ?? null;
};

const deleteQuietly = action => {
  try {
    action();
  } catch {
    // Resource was not created or is already gone.
  }
};

const removeRelease = tag => {
  deleteQuietly(() => {
    const release = ghApi(
      "GET",
      `/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
    );
    if (release?.id) {
      ghApi("DELETE", `/repos/${repo}/releases/${release.id}`);
    }
  });
};

const removeTag = tag => {
  deleteQuietly(() => {
    ghApi("DELETE", `/repos/${repo}/git/refs/tags/${encodeURIComponent(tag)}`);
  });
};

const remove = () => {
  const tag = releaseTarget();
  if (!tag) return;
  removeRelease(tag);
  removeTag(tag);
  console.log(`Removed unpublished release ${tag}`);
};

const commands = { delete: remove, preview, publish };
const run = commands[command] ?? publish;
try {
  run();
} catch (error) {
  console.error(error.stdout?.toString?.() || error.message || error);
  process.exit(1);
}
