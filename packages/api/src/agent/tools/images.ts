import type { IAgentAction } from "@uikit/protocol";
import type { Env } from "../../env";
import { safeRemoteUrl } from "../../remote-url";
import { fetchRemoteImage } from "../../remote-fetch";
import { readLimitedBody } from "../../image-body";
import type { IToolResult } from "./result";

export type IImageInput = {
  url?: string;
  alt?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  icon?: boolean;
};

const DEFAULT_ORIGIN = "https://jam.zsx.app";

export const appOrigin = (env: Env) =>
  env.APP_ORIGIN?.split(",")[0]?.trim() ?? DEFAULT_ORIGIN;

const imageOrigin = (env: Env) =>
  env.APP_ORIGIN?.split(",")[0] ?? DEFAULT_ORIGIN;

export const imageAction = (input: IImageInput, src: string): IAgentAction => ({
  type: "add_image",
  src,
  alt: input.alt ?? "Image",
  x: input.x ?? 100,
  y: input.y ?? 100,
  width: input.width ?? 320,
  height: input.height ?? 240,
  icon: input.icon,
});

export const readDataImage = (url: string) => {
  const match =
    /^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,([a-z0-9+/=]+)$/i.exec(
      url,
    );
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
  return bytes.byteLength > 10 * 1024 * 1024
    ? null
    : { body: bytes, type: match[1] };
};

export const readRemoteBody = async (response: Response) => {
  const type = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/i.test(type)) return null;
  const body = await readLimitedBody(response, 10 * 1024 * 1024);
  return body ? { body, type } : null;
};

export const readRemoteImage = async (url: string, origin: string) => {
  const target = safeRemoteUrl(url, origin);
  if (!target) return null;
  const response = await fetchRemoteImage(target);
  return response ? readRemoteBody(response) : null;
};

export const readImage = async (url: string, origin: string) =>
  url.startsWith("data:") ? readDataImage(url) : readRemoteImage(url, origin);

export const storeImage = async (
  bucket: Env["BUCKET"],
  docId: string,
  url: string,
  origin: string,
) => {
  const image = await readImage(url, origin);
  if (!image) return null;
  const assetId = crypto.randomUUID();
  const key = `docs/${docId}/${assetId}`;
  await bucket.put(key, image.body, {
    httpMetadata: { contentType: image.type },
    customMetadata: { docId, source: "agent" },
  });
  return `/api/assets/${docId}/${assetId}`;
};

export const fetchImageSearch = async (origin: string, query: string) => {
  try {
    const response = await fetch(
      `${origin}/api/images/search?q=${encodeURIComponent(query)}`,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      results?: {
        title: string;
        thumbnail: string;
        width: number | null;
        height: number | null;
        creator: string | null;
        license: string | null;
      }[];
    };
    return (data.results ?? []).slice(0, 8).map(result => ({
      title: result.title,
      thumbnail: result.thumbnail,
      width: result.width,
      height: result.height,
      creator: result.creator,
      license: result.license,
    }));
  } catch {
    return null;
  }
};

export const searchImages = async (
  args: unknown,
  origin: string,
): Promise<IToolResult> => {
  const query = String((args as { query?: unknown }).query ?? "").trim();
  if (!query) {
    return {
      output: [{ type: "text", text: "Query is required." }],
    };
  }
  const results = await fetchImageSearch(origin, query);
  return results
    ? {
        output: [{ type: "text", text: JSON.stringify({ results }) }],
      }
    : {
        output: [{ type: "text", text: "Image search is unavailable." }],
      };
};

const imageError = (text: string): { result: IToolResult } => ({
  result: { output: [{ type: "text", text }] },
});

export const insertImageResult = async (
  env: Env,
  docId: string | null,
  canEdit: boolean,
  args: unknown,
): Promise<{ result: IToolResult; action?: IAgentAction }> => {
  if (!canEdit) return imageError("Only board editors can add images.");
  const input = args as IImageInput;
  if (!docId) return imageError("Board id is missing.");
  const url = input.url?.trim();
  if (!url) return imageError("Image URL is required.");
  const src = await storeImage(env.BUCKET, docId, url, imageOrigin(env));
  if (!src) {
    return imageError(
      "Could not read that image. Use an http(s) image URL or an image data URL.",
    );
  }
  return {
    result: {
      output: [
        {
          type: "text",
          text: `Stored image and added it at (${input.x ?? 100}, ${input.y ?? 100}).`,
        },
      ],
    },
    action: imageAction(input, src),
  };
};
