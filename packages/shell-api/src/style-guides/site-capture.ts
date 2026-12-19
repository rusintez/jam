import { findTags, tagAttributes } from "./html";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;
const MAX_HTML_CHARS = 1_200_000;
const MAX_CSS_CHARS = 200_000;
const MAX_STYLESHEETS = 4;

export type ISiteFetcher = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type ISiteCapture = {
  url: string;
  html: string;
  css: string;
  warnings: string[];
};

const BLOCKED_HOSTS = /(^|\.)(localhost|local|internal|home\.arpa)$/;
const PRIVATE_FIRST_OCTETS = new Set([0, 10, 127]);
const PRIVATE_V6_PREFIXES = ["fc", "fd", "fe80", "ff"];

const privateIpv4Pair = (a: number, b: number) => {
  if (a === 169) return b === 254;
  if (a === 172) return b >= 16 && b <= 31;
  if (a === 192) return b === 168;
  if (a === 100) return b >= 64 && b <= 127;
  return false;
};

const privateIpv4 = (host: string) => {
  const octets = host.split(".").map(Number);
  const valid = octets.every(
    value => Number.isInteger(value) && value >= 0 && value <= 255,
  );
  if (octets.length !== 4 || !valid) return false;
  const [a, b] = octets as [number, number, number, number];
  return PRIVATE_FIRST_OCTETS.has(a) || a >= 224 || privateIpv4Pair(a, b);
};

const privateIpv6 = (host: string) =>
  host === "::1" ||
  host === "::" ||
  PRIVATE_V6_PREFIXES.some(prefix => host.startsWith(prefix));

const hostIsPrivate = (hostname: string) => {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".") || BLOCKED_HOSTS.test(host)) return true;
  return host.includes(":") ? privateIpv6(host) : privateIpv4(host);
};

const parseUrl = (trimmed: string) => {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    return new URL(withScheme);
  } catch {
    throw new Error("Enter a valid website URL");
  }
};

const validateUrl = (parsed: URL) => {
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Website URL must start with http:// or https://");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Website URL must not include credentials");
  }
  if (hostIsPrivate(parsed.hostname)) {
    throw new Error("Enter a public website URL");
  }
  parsed.hash = "";
  return parsed;
};

export const normalizeSiteUrl = (input: string) => {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Enter a website URL");
  return validateUrl(parseUrl(trimmed));
};

const fetchWithTimeout = async (
  fetcher: ISiteFetcher,
  url: string,
  headers: Record<string, string>,
) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetcher(url, {
      headers,
      redirect: "manual",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

const redirectTarget = (response: Response, input: URL, redirects: number) => {
  if (redirects >= MAX_REDIRECTS) {
    throw new Error("Website redirected too many times");
  }
  const location = response.headers.get("location");
  if (!location) throw new Error("Website returned an invalid redirect");
  return normalizeSiteUrl(new URL(location, input).toString());
};

const readPageHtml = async (response: Response) => {
  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_HTML_CHARS * 2) {
    throw new Error("Website page is too large to analyze");
  }
  const html = (await response.text()).slice(0, MAX_HTML_CHARS);
  const contentType = (
    response.headers.get("content-type") ?? ""
  ).toLowerCase();
  if (
    !/html|xhtml/.test(contentType) &&
    !/^\s*<!doctype html|<html/i.test(html)
  ) {
    throw new Error("URL did not return an HTML page");
  }
  return html;
};

const fetchPage = async (
  input: URL,
  fetcher: ISiteFetcher,
  redirects = 0,
): Promise<{ url: string; html: string }> => {
  let response: Response;
  try {
    response = await fetchWithTimeout(fetcher, input.toString(), {
      accept: "text/html,application/xhtml+xml",
      "user-agent": "BreezyBrandGuide/1.0 (+https://breezy.zsx.app)",
    });
  } catch {
    throw new Error(
      "Could not reach that website. Check the URL and try again.",
    );
  }
  if (response.status >= 300 && response.status < 400) {
    const next = redirectTarget(response, input, redirects);
    return fetchPage(next, fetcher, redirects + 1);
  }
  if (!response.ok) throw new Error(`Website returned HTTP ${response.status}`);
  return { url: input.toString(), html: await readPageHtml(response) };
};

const stylesheetHref = (tag: string) => {
  const attrs = tagAttributes(tag);
  const rel = (attrs.rel ?? "").toLowerCase();
  if (!/\bstylesheet\b/.test(rel)) return null;
  return attrs.href?.trim() || null;
};

const resolveStylesheet = (href: string, base: URL) => {
  try {
    const resolved = new URL(href, base);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return normalizeSiteUrl(resolved.toString()).toString();
  } catch {
    return null;
  }
};

const stylesheetLinks = (html: string, base: URL) => {
  const links: string[] = [];
  for (const tag of findTags(html, "link")) {
    const href = stylesheetHref(tag);
    if (!href) continue;
    const resolved = resolveStylesheet(href, base);
    if (resolved && !links.includes(resolved)) links.push(resolved);
    if (links.length >= MAX_STYLESHEETS) break;
  }
  return links;
};

const inlineStyleAttributes = (html: string) =>
  Array.from(
    html.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi),
    match => `* { ${match[1] ?? match[2] ?? ""} }`,
  ).join("\n");

const inlineStyles = (html: string) =>
  [
    ...Array.from(
      html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
      match => match[1] ?? "",
    ),
    inlineStyleAttributes(html),
  ].join("\n");

const fetchCss = async (
  url: string,
  fetcher: ISiteFetcher,
  warnings: string[],
) => {
  try {
    const response = await fetchWithTimeout(fetcher, url, {
      accept: "text/css,*/*;q=0.1",
      "user-agent": "BreezyBrandGuide/1.0 (+https://breezy.zsx.app)",
    });
    if (!response.ok) return "";
    return (await response.text()).slice(0, MAX_CSS_CHARS);
  } catch {
    warnings.push("Some site styles could not be read.");
    return "";
  }
};

export const captureSite = async (
  input: string,
  fetcher: ISiteFetcher = fetch,
): Promise<ISiteCapture> => {
  const url = normalizeSiteUrl(input);
  const page = await fetchPage(url, fetcher);
  const base = new URL(page.url);
  const warnings: string[] = [];
  const links = stylesheetLinks(page.html, base);
  const stylesheets = await Promise.all(
    links.map(link => fetchCss(link, fetcher, warnings)),
  );
  return {
    url: page.url,
    html: page.html,
    css: [inlineStyles(page.html), ...stylesheets].filter(Boolean).join("\n"),
    warnings: [...new Set(warnings)],
  };
};
