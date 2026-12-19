import type { ToolRegistration } from "@earendil-works/pi-durable";
import {
  ASPECT_RATIOS,
  IMAGE_MIME_TYPES,
  IMAGE_SIZES,
  THINKING_LEVELS,
} from "../image-gen";
import { proposalSchema } from "./prompts";

export type IToolDefinition = Pick<
  ToolRegistration,
  "name" | "description" | "parameters" | "replay"
>;

export const editBoardDefinition = {
  name: "edit_board",
  description:
    "Edit the board immediately and return the actions applied by the board UI. Use world coordinates from the board context.",
  parameters: proposalSchema,
  replay: "safe",
} satisfies IToolDefinition;

export const boardOutlineDefinition = {
  name: "board_outline",
  description:
    "Read a compact outline of the board: title, counts, selection, viewport, and up to N objects without code bodies.",
  parameters: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 80 },
    },
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const boardReadDefinition = {
  name: "board_read",
  description:
    "Read full text and metadata for up to 20 objects. Code blocks return metadata and a board_code hint, not the body.",
  parameters: {
    type: "object",
    properties: {
      ids: { type: "array", items: { type: "string" }, maxItems: 20 },
      fields: { type: "array", items: { type: "string" }, maxItems: 12 },
    },
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const boardSearchDefinition = {
  name: "board_search",
  description: "Search board text and return matching object IDs and previews.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", minLength: 1, maxLength: 200 },
      limit: { type: "integer", minimum: 1, maximum: 20 },
    },
    required: ["query"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const boardRegionDefinition = {
  name: "board_region",
  description: "List objects intersecting a world-coordinate region.",
  parameters: {
    type: "object",
    properties: {
      x: { type: "number" },
      y: { type: "number" },
      width: { type: "number", exclusiveMinimum: 0 },
      height: { type: "number", exclusiveMinimum: 0 },
      limit: { type: "integer", minimum: 1, maximum: 40 },
    },
    required: ["x", "y", "width", "height"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const boardCodeDefinition = {
  name: "board_code",
  description:
    "Read a line range from a code block. Returns line numbers, language, hash, and the next line. Max 120 lines / 8k characters.",
  parameters: {
    type: "object",
    properties: {
      id: { type: "string", minLength: 1, maxLength: 120 },
      startLine: { type: "integer", minimum: 1 },
      endLine: { type: "integer", minimum: 1 },
    },
    required: ["id"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const boardCommentsDefinition = {
  name: "board_comments",
  description: "Read recent board comment threads and messages.",
  parameters: {
    type: "object",
    properties: {
      resolved: { type: "boolean" },
    },
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const memoryDefinition = {
  name: "remember",
  description: "Store a concise durable board memory for later conversations.",
  parameters: {
    type: "object",
    properties: {
      text: { type: "string", minLength: 1, maxLength: 2_000 },
      tags: { type: "string", maxLength: 200 },
    },
    required: ["text"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const recallDefinition = {
  name: "recall",
  description: "Recall durable board memories matching a query.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", minLength: 1, maxLength: 200 },
    },
    required: ["query"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const startPreviewDefinition = {
  name: "start_preview",
  description:
    "Start a web server in the board's Fly Sprite and return an authenticated preview URL.",
  parameters: {
    type: "object",
    properties: {
      command: { type: "string", minLength: 1, maxLength: 4_000 },
      port: { type: "integer", minimum: 1024, maximum: 65535 },
    },
    required: ["command", "port"],
    additionalProperties: false,
  },
  replay: "unsafe",
} satisfies IToolDefinition;

export const spawnDefinition = {
  name: "spawn_subagent",
  description:
    "Start a background subagent without blocking the parent chat. Use for long research or implementation tasks. Its result appears in the activity panel.",
  parameters: {
    type: "object",
    properties: {
      task: { type: "string", minLength: 1, maxLength: 8_000 },
      title: { type: "string", maxLength: 120 },
    },
    required: ["task"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const delegateDefinition = {
  name: "delegate_task",
  description:
    "Delegate a self-contained research, implementation, or review task to a child agent. The child has the same board tools and returns its result.",
  parameters: {
    type: "object",
    properties: {
      task: { type: "string", minLength: 1, maxLength: 8_000 },
    },
    required: ["task"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const shellDefinition = {
  name: "shell",
  description:
    "Run a bash command in the board's isolated Fly Sprite. Node 24 is available; the working directory is /home/sprite. Install packages with npm.",
  parameters: {
    type: "object",
    properties: {
      command: { type: "string", minLength: 1, maxLength: 4_000 },
      cwd: { type: "string", maxLength: 500 },
    },
    required: ["command"],
    additionalProperties: false,
  },
  replay: "unsafe",
} satisfies IToolDefinition;

export const spriteSkillDefinition = {
  name: "sprite_skill",
  description:
    "Load the official Fly.io/Sprites skill from the board Sprite. Use for Fly platform work, Sprites, services, checkpoints, networking, MCP, deployment, and Fly branding. Set reference to load a specific reference file after reading SKILL.md.",
  parameters: {
    type: "object",
    properties: {
      name: { type: "string", enum: ["fly", "brand"] },
      reference: {
        type: "string",
        description:
          "Optional reference filename, e.g. sprites.md or safety.md",
      },
    },
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const searchImagesDefinition = {
  name: "search_images",
  description:
    "Search open image sources for a query. Returns title, thumbnail URL, dimensions, creator, and license.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", minLength: 1, maxLength: 160 } },
    required: ["query"],
    additionalProperties: false,
  },
  replay: "safe",
} satisfies IToolDefinition;

export const insertIconDefinition = {
  name: "insert_icon",
  description:
    "Search Iconify and insert a vector icon on the board. Use for arrows, robots, checkmarks, database, cloud, and UI symbols. Returns the inserted icon name.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", minLength: 1, maxLength: 120 },
      x: { type: "number" },
      y: { type: "number" },
      width: { type: "number", minimum: 16, maximum: 512 },
      height: { type: "number", minimum: 16, maximum: 512 },
      color: {
        type: "string",
        pattern: "^#[0-9a-fA-F]{6}$",
        description: "Optional hex color for the icon",
      },
      surface: {
        type: "string",
        enum: ["transparent", "card"],
        description:
          "Transparent by default; card adds a subtle rounded surface.",
      },
    },
    required: ["query", "x", "y"],
    additionalProperties: false,
  },
  replay: "unsafe",
} satisfies IToolDefinition;

export const generateImageDefinition = {
  name: "generate_image",
  description:
    "Generate a new image with Gemini Nano Banana 3 and add it to the board. Use for illustrations, icons, logos, textures, photos, and restyling existing board images (pass their object IDs as referenceIds). Do not use search_images when the user asks you to create or generate an image. Stores the image in board R2 and emits an add_image action.",
  parameters: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 4_000,
        description: "Detailed description of the image to create or edit.",
      },
      x: { type: "number", description: "Top-left world x." },
      y: { type: "number", description: "Top-left world y." },
      alt: { type: "string", maxLength: 300 },
      width: { type: "number" },
      height: { type: "number" },
      aspectRatio: { type: "string", enum: [...ASPECT_RATIOS] },
      imageSize: { type: "string", enum: [...IMAGE_SIZES] },
      transparent: {
        type: "boolean",
        description: "Transparent background (forces image/png).",
      },
      mimeType: { type: "string", enum: [...IMAGE_MIME_TYPES] },
      thinkingLevel: { type: "string", enum: [...THINKING_LEVELS] },
      referenceIds: {
        type: "array",
        items: { type: "string" },
        maxItems: 14,
        description:
          "Board image object IDs to use as references for editing or restyling.",
      },
      referenceAttachmentIds: {
        type: "array",
        items: { type: "string" },
        maxItems: 5,
        description:
          "Composer attachment IDs (listed in the user message) to use as image references.",
      },
    },
    required: ["prompt", "x", "y"],
    additionalProperties: false,
  },
  replay: "unsafe",
} satisfies IToolDefinition;

export const insertImageDefinition = {
  name: "insert_image",
  description:
    "Download an image URL or data URL, store it in this board's R2 assets, and propose placing it on the board.",
  parameters: {
    type: "object",
    properties: {
      url: { type: "string", minLength: 1, maxLength: 2_000 },
      alt: { type: "string", maxLength: 300 },
      x: { type: "number" },
      y: { type: "number" },
      width: { type: "number" },
      height: { type: "number" },
    },
    required: ["url", "x", "y"],
    additionalProperties: false,
  },
  replay: "unsafe",
} satisfies IToolDefinition;
