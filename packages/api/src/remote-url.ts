const PRIVATE_V4 =
  /^(localhost|0\.|127\.|10\.|192\.168\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/i;

const LOCAL_SUFFIXES = [".localhost", ".local", ".internal"];

const isPrivateV6 = (host: string) =>
  host === "::1" ||
  host === "::" ||
  host.startsWith("::ffff:") ||
  /^(fc|fd)[0-9a-f]*:/i.test(host) ||
  /^fe80:/i.test(host);

const isPrivateHost = (hostname: string) => {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || PRIVATE_V4.test(host) || isPrivateV6(host)) return true;
  return LOCAL_SUFFIXES.some(suffix => host.endsWith(suffix));
};

export function safeRemoteUrl(url: string, base: string) {
  let target: URL;
  try {
    target = new URL(url, base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(target.protocol)) return null;
  if (isPrivateHost(target.hostname)) return null;
  return target;
}
