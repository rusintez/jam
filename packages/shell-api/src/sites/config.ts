import type { Env } from "../env";

const DEFAULT_SITES_DOMAIN = "breezy.zsx.app";
const RESERVED_SLUGS = new Set([
  "www",
  "api",
  "app",
  "admin",
  "auth",
  "login",
  "mail",
  "desktop",
  "preview",
  "sites",
  "cdn",
  "assets",
  "static",
  "status",
]);

const isProduction = (env: Env) =>
  (env.ENVIRONMENT ?? "production") === "production";

export const sitesDomain = (env: Env) =>
  isProduction(env) ? (env.SITES_DOMAIN ?? DEFAULT_SITES_DOMAIN) : "localhost";

export const isReservedSlug = (slug: string) => RESERVED_SLUGS.has(slug);

const cleanSlug = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");

const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const normalizeSiteSlug = (raw: string): string => {
  const slug = cleanSlug(raw);
  if (!slug || !slugPattern.test(slug)) {
    throw new Error(
      "Slugs must be 1-63 lowercase letters, numbers, or hyphens",
    );
  }
  if (isReservedSlug(slug)) throw new Error(`Slug "${slug}" is reserved`);
  return slug;
};

export const suggestedSiteSlug = (title: string | undefined, port: number) => {
  const raw = cleanSlug(title ?? "") || `site-${port}`;
  if (!raw || isReservedSlug(raw)) return `site-${port}`;
  return raw;
};

export const siteHost = (env: Env, slug: string) =>
  `${slug}.${sitesDomain(env)}`;

export const siteUrl = (env: Env, slug: string) =>
  isProduction(env)
    ? `https://${siteHost(env, slug)}/`
    : `http://localhost:8788/__site/${slug}/`;

export const siteSlugFromRequest = (request: Request, env: Env) => {
  const host =
    (request.headers.get("host") ?? new URL(request.url).host)
      .toLowerCase()
      .split(":")[0] ?? "";
  const suffix = `.${sitesDomain(env)}`;
  if (!host.endsWith(suffix)) return null;
  const slug = host.slice(0, -suffix.length);
  if (!slug || slug.includes(".") || isReservedSlug(slug)) return null;
  return slugPattern.test(slug) ? slug : null;
};

export const isSiteHostRequest = (request: Request, env: Env) =>
  siteSlugFromRequest(request, env) !== null;

export const localSitePath = (pathname: string) => {
  const match = /^\/__site\/([a-z0-9][a-z0-9-]{0,61}[a-z0-9])(?:\/(.*))?$/.exec(
    pathname,
  );
  if (!match) return null;
  if (isReservedSlug(match[1]!)) return null;
  return { slug: match[1]!, path: match[2] ? `/${match[2]}` : "/" };
};
