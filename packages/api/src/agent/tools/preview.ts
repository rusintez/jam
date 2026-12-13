import type { Env } from "../../env";
import { startSpritePreview } from "../../sprites";
import type { IToolResult } from "./result";
import { appOrigin } from "./images";

const previewOutput = (
  origin: string,
  docId: string,
  port: number,
): IToolResult => {
  const url = `${origin}/api/docs/${docId}/preview/${port}/`;
  return {
    output: [
      {
        type: "text",
        text: `Preview started at ${url} (background process; first load may take a moment).`,
      },
    ],
  };
};

export const startPreviewResult = async (
  env: Env,
  docId: string | null,
  canEdit: boolean,
  args: unknown,
): Promise<IToolResult> => {
  if (!canEdit) {
    return {
      output: [
        {
          type: "text",
          text: "Only board editors can start previews.",
        },
      ],
    };
  }
  const input = args as { command?: string; port?: number };
  if (!input.command || !input.port) {
    return {
      output: [{ type: "text", text: "Command and port required." }],
    };
  }
  if (!docId) {
    return {
      output: [{ type: "text", text: "Board id is missing." }],
    };
  }
  if (!env.SPRITE_TOKEN) {
    return {
      output: [{ type: "text", text: "Sprites is not configured." }],
    };
  }
  try {
    await startSpritePreview(env, docId, input.command, input.port);
    return previewOutput(appOrigin(env), docId, input.port);
  } catch {
    return {
      output: [{ type: "text", text: "Could not start preview." }],
    };
  }
};
