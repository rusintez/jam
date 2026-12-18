const VERSION_URL = "/version.json";
const RELOAD_STORAGE_KEY = "shell:reload-version";
const CHECK_INTERVAL_MS = 30_000;

type IStorage = Pick<Storage, "getItem" | "setItem">;

let reloadRequested = false;

export const requestReload = (
  reload: () => void = () => globalThis.location.reload(),
) => {
  if (reloadRequested) return;
  reloadRequested = true;
  reload();
};

export const parseVersion = (value: unknown) => {
  if (typeof value !== "object" || value === null || !("version" in value)) {
    return null;
  }
  const version = value.version;
  return typeof version === "string" && version ? version : null;
};

export const fetchLatestVersion = async (
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> => {
  const response = await fetchImpl(VERSION_URL, { cache: "no-store" });
  if (!response.ok) return null;
  return parseVersion(await response.json().catch(() => null));
};

export const versionMismatch = (
  currentVersion: string,
  latestVersion: string | null,
) => Boolean(latestVersion && latestVersion !== currentVersion);

const readStoredVersion = (storage: IStorage | undefined) => {
  try {
    return storage?.getItem(RELOAD_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
};

const storeVersion = (storage: IStorage | undefined, version: string) => {
  try {
    storage?.setItem(RELOAD_STORAGE_KEY, version);
  } catch {
    // Storage can be unavailable in private/embedded contexts.
  }
};

export const reloadForVersion = (
  version: string,
  options: {
    storage?: IStorage;
    reload?: () => void;
  } = {},
) => {
  if (readStoredVersion(options.storage) === version) return;
  storeVersion(options.storage, version);
  requestReload(options.reload);
};

export const startVersionWatch = (
  currentVersion: string,
  options: {
    fetchLatest?: () => Promise<string | null>;
    storage?: IStorage;
    reload?: () => void;
    intervalMs?: number;
  } = {},
) => {
  const fetchLatest = options.fetchLatest ?? (() => fetchLatestVersion());
  const check = async () => {
    try {
      const latest = await fetchLatest();
      if (versionMismatch(currentVersion, latest)) {
        reloadForVersion(latest!, options);
      }
    } catch {
      // Offline or transient network errors: retry on next check.
    }
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void check();
  };
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
  document.addEventListener("visibilitychange", onVisible);
  const timer = globalThis.setInterval(
    onVisible,
    options.intervalMs ?? CHECK_INTERVAL_MS,
  );
  void check();
  return () => {
    window.removeEventListener("focus", check);
    window.removeEventListener("online", check);
    document.removeEventListener("visibilitychange", onVisible);
    globalThis.clearInterval(timer);
  };
};
