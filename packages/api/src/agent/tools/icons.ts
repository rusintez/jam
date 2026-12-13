import type { IAgentAction } from "@uikit/protocol";
import type { Env } from "../../env";
import { wrapIconSvg } from "@uikit/protocol/icon-surface";
import type { IToolResult } from "./result";
import { insertImageResult, type IImageInput } from "./images";

type IconInput = IImageInput & {
  query?: string;
  color?: string;
  surface?: "transparent" | "card";
};

const findIcon = async (query: string) => {
  const search = await fetch(
    `https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=1`,
  );
  if (!search.ok) return null;
  const data = (await search.json()) as { icons?: string[] };
  return data.icons?.[0] ?? null;
};

const iconUrl = (name: string, color?: string) => {
  const [prefix, icon] = name.split(":");
  if (!prefix || !icon) return null;
  const tint = `&color=${encodeURIComponent(color ?? "#6d5efc")}`;
  return `https://api.iconify.design/${prefix}/${icon}.svg?height=256${tint}`;
};

const svgDataUrl = (svg: string) => {
  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
};

const resolveIcon = async (query: string, color?: string) => {
  const name = await findIcon(query);
  if (!name) return null;
  const url = iconUrl(name, color);
  return url ? { name, url } : null;
};

const iconSource = async (url: string, surface?: "transparent" | "card") => {
  if (surface !== "card") return url;
  const svg = await fetch(url);
  if (!svg.ok) throw new Error("icon");
  return svgDataUrl(wrapIconSvg(await svg.text(), "card"));
};

export const insertIconResult = async (
  env: Env,
  docId: string | null,
  canEdit: boolean,
  args: unknown,
): Promise<{ result: IToolResult; action?: IAgentAction }> => {
  const input = args as IconInput;
  const query = input.query?.trim();
  if (!query) {
    return {
      result: {
        output: [{ type: "text", text: "Icon query is required." }],
      },
    };
  }
  try {
    const icon = await resolveIcon(query, input.color);
    if (!icon) {
      return {
        result: {
          output: [
            {
              type: "text",
              text: `No icon found for “${query}”.`,
            },
          ],
        },
      };
    }
    const url = await iconSource(icon.url, input.surface);
    return insertImageResult(env, docId, canEdit, {
      ...input,
      url,
      alt: query,
      width: input.width ?? 96,
      height: input.height ?? 96,
      icon: true,
    });
  } catch {
    return {
      result: {
        output: [{ type: "text", text: "Icon search is unavailable." }],
        isError: true,
      },
    };
  }
};
