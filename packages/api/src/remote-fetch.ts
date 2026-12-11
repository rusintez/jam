import { safeRemoteUrl } from "./remote-url";

const isRedirect = (status: number) => status >= 300 && status < 400;

export async function fetchRemoteImage(
  start: URL,
  fetcher: typeof fetch = fetch,
  maxHops = 4,
): Promise<Response | null> {
  let target: URL | null = start;
  for (let hop = 0; hop < maxHops; hop += 1) {
    if (!target) break;
    const response: Response = await fetcher(target, { redirect: "manual" });
    if (!isRedirect(response.status)) {
      return response.ok ? response : null;
    }
    const location: string | null = response.headers.get("location");
    target = location ? safeRemoteUrl(location, target.origin) : null;
  }
  return null;
}
