import type { Env } from "../env";

export const previewOrigin = (env: Env) =>
  (env.PREVIEW_ORIGIN ?? "https://preview.breezy.zsx.app").replace(/\/+$/, "");

export const isPreviewOriginRequest = (request: Request, env: Env) => {
  try {
    const host = (
      request.headers.get("host") ?? new URL(request.url).host
    ).toLowerCase();
    return host === new URL(previewOrigin(env)).host.toLowerCase();
  } catch {
    return false;
  }
};

export const artifactPreviewUrl = (
  env: Env,
  artifactId: string,
  versionId: string,
  entryPath: string,
) => {
  const cleanEntry = entryPath
    .split("/")
    .map(segment => encodeURIComponent(segment))
    .join("/");
  return `${previewOrigin(env)}/p/${encodeURIComponent(artifactId)}/${encodeURIComponent(versionId)}/${cleanEntry}`;
};
