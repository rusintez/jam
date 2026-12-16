import type { Env } from "../env";

export const desktopCookieName = "shell_desktop";
export const desktopSessionTtlSeconds = 60 * 60 * 8;

export const desktopOrigin = (env: Env) =>
  (env.DESKTOP_ORIGIN ?? "https://desktop.breezy.zsx.app").replace(/\/+$/, "");

export const desktopCookieHeader = (env: Env, token: string) => {
  const origin = desktopOrigin(env);
  const parts = [
    `${desktopCookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${desktopSessionTtlSeconds}`,
  ];
  if (
    env.DESKTOP_COOKIE_DOMAIN &&
    new URL(origin).hostname.endsWith(
      env.DESKTOP_COOKIE_DOMAIN.replace(/^\./, ""),
    )
  ) {
    parts.push(`Domain=${env.DESKTOP_COOKIE_DOMAIN}`);
  }
  if (origin.startsWith("https://")) parts.push("Secure");
  return parts.join("; ");
};
