import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const DEFAULT_PREVIEW_BUCKET = "breezy-dev-preview-assets";
export const PREVIEW_CONFIG = "wrangler.preview.jsonc";

const BOOLEAN_FLAGS = new Set([
  "ci",
  "dry-run",
  "keep-worktree",
  "no-cloud",
  "no-fetch",
  "no-install",
  "no-migrate",
  "no-preview",
  "skip-build",
  "delete-remote-branch",
]);

const OPTIONAL_DEV_VARS = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_CONNECT_CLIENT_ID",
  "GOOGLE_CONNECT_CLIENT_SECRET",
  "MICROSOFT_CONNECT_CLIENT_ID",
  "MICROSOFT_CONNECT_CLIENT_SECRET",
  "MICROSOFT_CONNECT_TENANT_ID",
  "DEEPSEEK_API_KEY",
  "SPRITE_API_URL",
  "SPRITES_TOKEN",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
  "OXWHISPER_URL",
];

export const parseArgs = argv => {
  const options = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      options._.push(token);
      continue;
    }
    const [key, inline] = token.slice(2).split("=", 2);
    if (BOOLEAN_FLAGS.has(key)) {
      options[key] = true;
      continue;
    }
    const next = argv[index + 1];
    const value =
      inline ??
      (next !== undefined && !next.startsWith("--")
        ? argv[++index]
        : undefined);
    if (value === undefined) throw new Error(`Missing value for --${key}`);
    options[key] = value;
  }
  return options;
};

export const exec = (
  command,
  args,
  {
    cwd = process.cwd(),
    env = process.env,
    inherit = false,
    allowFail = false,
  } = {},
) =>
  new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    if (!inherit) {
      child.stdout.on("data", chunk => {
        stdout += chunk;
      });
      child.stderr.on("data", chunk => {
        stderr += chunk;
      });
    }
    child.on("error", reject);
    child.on("close", code => {
      const result = { code: code ?? 1, stdout, stderr };
      if (result.code === 0 || allowFail) {
        resolvePromise(result);
        return;
      }
      reject(
        new Error(
          `${command} ${args.join(" ")} failed (${result.code}): ${stderr.trim() || stdout.trim()}`,
        ),
      );
    });
  });

export const git = (cwd, args, options = {}) =>
  exec("git", ["-C", cwd, ...args], { cwd, ...options });

export const gitRoot = async cwd => {
  const result = await git(cwd, ["rev-parse", "--show-toplevel"]);
  return result.stdout.trim();
};

export const primaryWorktree = async cwd => {
  const result = await git(cwd, ["worktree", "list", "--porcelain"]);
  const line = result.stdout
    .split(/\r?\n/)
    .find(row => row.startsWith("worktree "));
  if (!line) throw new Error("No primary git worktree found");
  return line.slice("worktree ".length).trim();
};

const parseRemotes = stdout => {
  const remotes = new Map();
  for (const line of stdout.split(/\r?\n/)) {
    const [name, url] = line.split(/\s+/);
    if (name && url && !remotes.has(name)) remotes.set(name, url);
  }
  return remotes;
};

const pickRemote = remotes => {
  const match = [...remotes].find(([, url]) => url.includes("brzy-dev/v5"));
  if (match) return match[0];
  if (remotes.has("origin")) return "origin";
  return [...remotes.keys()][0] ?? "origin";
};

export const detectRemote = async repoRoot => {
  const result = await git(repoRoot, ["remote", "-v"], { allowFail: true });
  return pickRemote(parseRemotes(result.stdout));
};

export const devPaths = mainRoot => {
  const home = resolve(
    process.env.BREEZY_DEV_HOME ?? join(dirname(mainRoot), "breezy-dev"),
  );
  const worktreesDir = resolve(
    process.env.BREEZY_DEV_WORKTREES_DIR ?? join(home, "worktrees"),
  );
  const secretsFile = resolve(
    process.env.BREEZY_DEV_ENV_FILE ?? join(home, "secrets.env"),
  );
  return { home, worktreesDir, secretsFile };
};

export const validateSlug = raw => {
  const slug = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!slug) throw new Error("A task slug is required");
  if (slug.length > 28)
    throw new Error("Task slug must be 28 characters or fewer");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(
      "Task slug must use lowercase letters, digits and single hyphens",
    );
  }
  return slug;
};

const cleanEnvLine = raw => {
  const line = raw.trim();
  if (!line || line.startsWith("#")) return null;
  return line.startsWith("export ") ? line.slice(7).trim() : line;
};

const unquote = value => {
  const quoted =
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"));
  return quoted && value.length >= 2 ? value.slice(1, -1) : value;
};

export const parseDotEnv = source => {
  const values = {};
  for (const raw of source.split(/\r?\n/)) {
    const line = cleanEnvLine(raw);
    if (!line) continue;
    const index = line.indexOf("=");
    if (index <= 0) continue;
    values[line.slice(0, index).trim()] = unquote(line.slice(index + 1).trim());
  }
  return values;
};

export const loadSecrets = secretsFile =>
  existsSync(secretsFile) ? parseDotEnv(readFileSync(secretsFile, "utf8")) : {};

export const secretValue = (secrets, key) =>
  process.env[key] ?? secrets[key] ?? "";

export const childEnv = secrets => ({ ...secrets, ...process.env });

export const writePrivateFile = (file, content) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, { mode: 0o600 });
  chmodSync(file, 0o600);
};

export const taskFileOf = worktree =>
  join(worktree, ".breezy-dev", "task.json");

export const readTask = worktree => {
  const file = taskFileOf(worktree);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
};

export const writeTask = (worktree, task) => {
  mkdirSync(join(worktree, ".breezy-dev"), { recursive: true });
  writeFileSync(taskFileOf(worktree), `${JSON.stringify(task, null, 2)}\n`);
};

const existingTasks = worktreesDir => {
  if (!existsSync(worktreesDir)) return [];
  const tasks = [];
  for (const entry of readdirSync(worktreesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const task = readTask(join(worktreesDir, entry.name));
    if (task) tasks.push(task);
  }
  return tasks;
};

export const allocateSlot = worktreesDir => {
  const used = new Set(existingTasks(worktreesDir).map(task => task.slot));
  for (let slot = 0; slot < 100; slot += 1) {
    if (!used.has(slot)) return slot;
  }
  throw new Error("No free worktree slot (max 100 live worktrees)");
};

const sleep = ms =>
  new Promise(resolvePromise => setTimeout(resolvePromise, ms));

export const withLock = async (dir, fn) => {
  mkdirSync(dir, { recursive: true });
  const lock = join(dir, ".scaffold.lock");
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      mkdirSync(lock);
      try {
        return await fn();
      } finally {
        rmSync(lock, { recursive: true, force: true });
      }
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      await sleep(100);
    }
  }
  throw new Error("Timed out waiting for the scaffold lock");
};

export const nameFor = slug => `breezy-${slug}`;

export const cloudflareAuth = secrets => {
  let token = secretValue(secrets, "CLOUDFLARE_API_TOKEN");
  if (!token) token = readWranglerOauthToken();
  const accountId = secretValue(secrets, "CLOUDFLARE_ACCOUNT_ID");
  if (!token || !accountId) {
    throw new Error(
      "Cloudflare credentials required: set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in /workspace/breezy-dev/secrets.env (or the repo secrets in CI)",
    );
  }
  return { token, accountId };
};

const readWranglerOauthToken = () => {
  const configHome = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  const files = [
    process.env.WRANGLER_CONFIG,
    join(configHome, ".wrangler", "config", "default.toml"),
    join(homedir(), ".wrangler", "config", "default.toml"),
  ].filter(Boolean);
  for (const file of files) {
    if (!existsSync(file)) continue;
    const match = readFileSync(file, "utf8").match(
      /^\s*oauth_token\s*=\s*"([^"]+)"/m,
    );
    if (match) return match[1];
  }
  return "";
};

export const cfApi = async (auth, method, pathname, body) => {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4${pathname}`,
    {
      method,
      headers: {
        authorization: `Bearer ${auth.token}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const reason = payload.errors?.[0]?.message ?? response.statusText;
    const error = new Error(`Cloudflare API ${method} ${pathname}: ${reason}`);
    error.status = response.status;
    throw error;
  }
  return payload.result;
};

export const workerSubdomain = async auth => {
  const result = await cfApi(
    auth,
    "GET",
    `/accounts/${auth.accountId}/workers/subdomain`,
  );
  const subdomain = result?.subdomain ?? result;
  if (!subdomain || typeof subdomain !== "string") {
    throw new Error("Could not resolve the workers.dev subdomain");
  }
  return subdomain;
};

export const ensureD1 = async (auth, name) => {
  const existing = await cfApi(
    auth,
    "GET",
    `/accounts/${auth.accountId}/d1/database?name=${encodeURIComponent(name)}`,
  );
  const rows = Array.isArray(existing) ? existing : [];
  const found = rows.find(row => row.name === name);
  if (found?.uuid) return found.uuid;
  const created = await cfApi(
    auth,
    "POST",
    `/accounts/${auth.accountId}/d1/database`,
    {
      name,
    },
  );
  if (!created?.uuid) throw new Error(`Could not create D1 database ${name}`);
  return created.uuid;
};

export const ensurePreviewBucket = async (
  auth,
  name = DEFAULT_PREVIEW_BUCKET,
) => {
  try {
    await cfApi(auth, "POST", `/accounts/${auth.accountId}/r2/buckets`, {
      name,
    });
  } catch (error) {
    const exists =
      error.status === 409 ||
      /already exists|already owned|10004/i.test(error.message);
    if (!exists) throw error;
  }
};

const isMissing = error =>
  error.status === 404 ||
  /not found|does not exist|no such/i.test(error.message ?? "");

const logCloudError = (log, what, error) => {
  if (error.status === 401 || error.status === 403) throw error;
  if (!isMissing(error))
    log(`Warning: could not delete ${what}: ${error.message}`);
};

const deleteWorker = async (auth, worker, log) => {
  try {
    await cfApi(
      auth,
      "DELETE",
      `/accounts/${auth.accountId}/workers/scripts/${encodeURIComponent(worker)}?force=true`,
    );
    log(`Deleted preview worker ${worker}`);
  } catch (error) {
    logCloudError(log, `worker ${worker}`, error);
  }
};

const d1Uuid = async (auth, name) => {
  const rows = await cfApi(
    auth,
    "GET",
    `/accounts/${auth.accountId}/d1/database?name=${encodeURIComponent(name)}`,
  );
  const found = (Array.isArray(rows) ? rows : []).find(
    row => row.name === name,
  );
  return found?.uuid ?? null;
};

const deleteD1 = async (auth, name, log) => {
  try {
    const uuid = await d1Uuid(auth, name);
    if (!uuid) return;
    await cfApi(
      auth,
      "DELETE",
      `/accounts/${auth.accountId}/d1/database/${uuid}`,
    );
    log(`Deleted preview D1 ${name}`);
  } catch (error) {
    logCloudError(log, `D1 ${name}`, error);
  }
};

export const deletePreviewCloud = async (
  auth,
  { worker, d1 },
  options = {},
) => {
  const log = options.log ?? console.log;
  if (options.dryRun === true) {
    log(
      `[dry-run] delete worker ${worker ?? "(none)"} and D1 ${d1 ?? "(none)"}`,
    );
    return;
  }
  if (worker) await deleteWorker(auth, worker, log);
  if (d1) await deleteD1(auth, d1, log);
};

export const deleteGithubBranch = async (branch, log = console.log) => {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return false;
  const api = (process.env.GITHUB_API_URL ?? "https://api.github.com").replace(
    /\/+$/,
    "",
  );
  const ref = branch.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${api}/repos/${repo}/git/refs/heads/${ref}`, {
    method: "DELETE",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
    },
  });
  if (response.ok || response.status === 404 || response.status === 422) {
    log(`Deleted remote branch ${branch}`);
    return true;
  }
  log(`Warning: could not delete remote branch ${branch} (${response.status})`);
  return false;
};

export const previewNames = slug => ({
  worker: nameFor(slug),
  d1: nameFor(slug),
  url: null,
});

export const renderDevVars = (task, secrets) => {
  const uiOrigin = task.urls.ui;
  const lines = [
    "# Generated by scripts/breezy-dev/scaffold.mjs; local only, do not commit.",
    "ENVIRONMENT=development",
    `AUTH_ORIGIN=${uiOrigin}`,
    `SHELL_APP_ORIGIN=${uiOrigin},${uiOrigin.replace("localhost", "127.0.0.1")}`,
    `DESKTOP_ORIGIN=${task.urls.api}`,
    `SESSION_SECRET=${secretValue(secrets, "SESSION_SECRET") || randomBytes(24).toString("hex")}`,
    `DEEPSEEK_MODEL=${secretValue(secrets, "DEEPSEEK_MODEL") || "deepseek-flash"}`,
  ];
  for (const key of OPTIONAL_DEV_VARS) {
    const value = secretValue(secrets, key);
    if (value) lines.push(`${key}=${value}`);
  }
  return `${lines.join("\n")}\n`;
};

export const quoteShell = value =>
  `'${String(value).replaceAll("'", "'\"'\"'")}'`;

export const renderEnvScript = (task, paths) => {
  const exports = {
    BREEZY_DEV_HOME: paths.home,
    BREEZY_SECRETS_FILE: paths.secretsFile,
    BREEZY_TASK: task.slug,
    BREEZY_BRANCH: task.branch,
    BREEZY_WORKTREE: task.worktree,
    SHELL_API_PORT: String(task.ports.api),
    SHELL_UI_PORT: String(task.ports.ui),
    SHELL_API_ORIGIN: task.urls.api,
    SHELL_UI_ORIGIN: task.urls.ui,
  };
  if (task.issue) exports.BREEZY_ISSUE = task.issue;
  if (task.preview) {
    exports.BREEZY_PREVIEW_WORKER = task.preview.worker;
    exports.BREEZY_PREVIEW_D1 = task.preview.d1;
    if (task.preview.url) exports.BREEZY_PREVIEW_URL = task.preview.url;
  }
  const lines = [
    "# Generated by scripts/breezy-dev/scaffold.mjs. Source before running commands.",
    ...Object.entries(exports).map(
      ([key, value]) => `export ${key}=${quoteShell(value)}`,
    ),
    `if [ -f ${quoteShell(paths.secretsFile)} ]; then`,
    "  set -a",
    `  . ${quoteShell(paths.secretsFile)}`,
    "  set +a",
    "fi",
    "",
  ];
  return lines.join("\n");
};

export const writeWorktreeEnv = (worktree, task, paths, secrets) => {
  const shellApi = join(worktree, "packages", "shell-api");
  const shellUi = join(worktree, "packages", "shell-ui");
  writePrivateFile(join(shellApi, ".dev.vars"), renderDevVars(task, secrets));
  writeFileSync(
    join(shellUi, ".env.local"),
    `SHELL_API_ORIGIN=${task.urls.api}\nSHELL_UI_PORT=${task.ports.ui}\n`,
  );
  writePrivateFile(
    join(worktree, ".breezy-dev", "env.sh"),
    renderEnvScript(task, paths),
  );
};

export const parseJsonc = source =>
  JSON.parse(
    source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/,\s*([}\]])/g, "$1"),
  );

export const renderPreviewConfig = (worktree, task, databaseId) => {
  const base = parseJsonc(
    readFileSync(
      join(worktree, "packages", "shell-api", "wrangler.jsonc"),
      "utf8",
    ),
  );
  const vars = {
    ...base.vars,
    ENVIRONMENT: "preview",
    AUTH_ORIGIN: task.preview.url,
    SHELL_APP_ORIGIN: task.preview.url,
  };
  delete vars.DESKTOP_ORIGIN;
  delete vars.DESKTOP_COOKIE_DOMAIN;
  delete vars.PREVIEW_ORIGIN;
  delete vars.SITES_DOMAIN;
  const config = {
    name: task.preview.worker,
    main: base.main,
    compatibility_date: base.compatibility_date,
    compatibility_flags: base.compatibility_flags,
    workers_dev: true,
    preview_urls: false,
    assets: base.assets,
    vars,
    d1_databases: [
      {
        binding: "DB",
        database_name: task.preview.d1,
        database_id: databaseId,
        migrations_dir: base.d1_databases?.[0]?.migrations_dir ?? "migrations",
      },
    ],
    r2_buckets: [{ binding: "BUCKET", bucket_name: DEFAULT_PREVIEW_BUCKET }],
    durable_objects: base.durable_objects,
    migrations: base.migrations,
    browser: base.browser,
    ai: base.ai,
  };
  return `${JSON.stringify(config, null, 2)}\n`;
};
