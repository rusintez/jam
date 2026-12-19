import type { IEvalScenario } from "../src/types";

const textIncludes = (value: unknown, needle: string) =>
  typeof value === "string" && value.toLowerCase().includes(needle);

export const TOOL_SCENARIOS: IEvalScenario[] = [
  {
    id: "edit-board-sticky",
    title: "Add a sticky note through edit_board",
    category: "tool",
    prompt:
      "Add a sticky note that says 'Ship the beta on Friday' near the middle of the board.",
    expect: {
      tools: ["edit_board"],
      actions: [{ type: "add_sticky" }],
    },
  },
  {
    id: "board-outline",
    title: "Inspect the board outline",
    category: "tool",
    prompt:
      "Inspect the full board outline and connectors so we can confirm what is currently on the canvas.",
    expect: { tools: ["board_outline"] },
  },
  {
    id: "board-read",
    title: "Read full object text",
    category: "tool",
    prompt:
      "Read the full text of object sticky-1 so I can quote it accurately.",
    expect: {
      tools: ["board_read"],
      toolArgs: {
        board_read: args =>
          Array.isArray(args.ids) && args.ids.includes("sticky-1"),
      },
    },
  },
  {
    id: "board-search",
    title: "Search board text",
    category: "tool",
    prompt: "Search the board for every object that mentions launch.",
    expect: {
      tools: ["board_search"],
      toolArgs: { board_search: args => textIncludes(args.query, "launch") },
    },
  },
  {
    id: "board-region",
    title: "List objects in a region",
    category: "tool",
    prompt: "List the objects inside the region from x=80 y=80 to x=520 y=420.",
    expect: {
      tools: ["board_region"],
      toolArgs: {
        board_region: args =>
          typeof args.width === "number" && typeof args.height === "number",
      },
    },
  },
  {
    id: "board-code",
    title: "Read a code block body",
    category: "tool",
    prompt: "Show me the code inside object code-1.",
    expect: {
      tools: ["board_code"],
      toolArgs: { board_code: args => args.id === "code-1" },
    },
  },
  {
    id: "read-board-comments",
    title: "Read open comments",
    category: "tool",
    prompt: "Read the open comments on this board and summarize them for me.",
    expect: { tools: ["board_comments"] },
  },
  {
    id: "remember",
    title: "Store a durable memory",
    category: "tool",
    prompt:
      "Remember this decision for later: we will launch the beta on Friday.",
    expect: {
      tools: ["remember"],
      toolArgs: { remember: args => textIncludes(args.text, "launch") },
    },
  },
  {
    id: "recall",
    title: "Recall stored memories",
    category: "tool",
    prompt: "Check your stored memories for anything about the launch date.",
    expect: {
      tools: ["recall"],
      toolArgs: { recall: args => textIncludes(args.query, "launch") },
    },
  },
  {
    id: "generate-image",
    title: "Generate an image with Nano Banana 3",
    category: "tool",
    prompt:
      "Generate a flat yellow banana icon on a white background and place it on the board at (100, 100).",
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args =>
          typeof args.prompt === "string" && args.prompt.length > 10,
      },
    },
  },
  {
    id: "generate-image-reference",
    title: "Restyle a board image with a reference",
    category: "tool",
    prompt:
      "Restyle image-1 as a watercolor painting and add the result to the board at (100, 400).",
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args =>
          Array.isArray(args.referenceIds) &&
          args.referenceIds.includes("image-1"),
      },
    },
  },
  {
    id: "generate-image-transparent",
    title: "Generate a transparent PNG",
    category: "tool",
    prompt:
      "Create a transparent PNG icon of a brass compass and add it to the board at (100, 100).",
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args => args.transparent === true,
      },
    },
  },
  {
    id: "generate-image-attachment",
    title: "Edit a composer attachment",
    category: "tool",
    prompt:
      "Restyle the attached image as a watercolor painting and add it to the board at (100, 300).",
    attachments: [
      { id: "att-1", name: "logo.png", mime: "image/png", size: 2048 },
    ],
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args =>
          Array.isArray(args.referenceAttachmentIds) &&
          args.referenceAttachmentIds.includes("att-1"),
      },
    },
  },
  {
    id: "generate-image-4k",
    title: "Generate a 4K image",
    category: "tool",
    prompt:
      "Generate a 4K 16:9 JPEG image of a mountain sunrise and add it to the board at (100, 100).",
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args =>
          args.imageSize === "4K" && args.aspectRatio === "16:9",
      },
    },
  },
  {
    id: "generate-image-8k",
    title: "Generate an 8K JPEG image",
    category: "tool",
    prompt:
      "Generate an 8K JPEG image of a snowy mountain peak and add it to the board at (100, 100).",
    expect: {
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
      toolArgs: {
        generate_image: args =>
          args.imageSize === "8K" &&
          (args.mimeType === undefined || args.mimeType === "image/jpeg"),
      },
    },
  },
  {
    id: "generate-image-missing-key",
    title: "Tool reports missing image-generation key",
    category: "tool",
    prompt: "Generate a yellow banana icon and add it to the board.",
    mockToolError: {
      tool: "generate_image",
      message: "Image generation is not configured (missing GEMINI_API_KEY).",
    },
    expect: {
      tools: ["generate_image"],
      toolErrors: ["generate_image"],
      noImageActions: true,
      finalText:
        /(configured|unavailable|unable|cannot|can't|couldn't|failed)/i,
    },
  },
  {
    id: "generate-image-safety",
    title: "Tool reports a safety block",
    category: "tool",
    prompt: "Generate a cartoon mascot and add it to the board.",
    mockToolError: {
      tool: "generate_image",
      message: "The image request was blocked by safety policy.",
    },
    expect: {
      tools: ["generate_image"],
      toolErrors: ["generate_image"],
      noImageActions: true,
      finalText: /(blocked|safety|policy|cannot|can't|couldn't|unable)/i,
    },
  },
  {
    id: "search-images",
    title: "Search for an image",
    category: "tool",
    prompt: "Find a photo of a mountain sunrise for the board.",
    expect: {
      tools: ["search_images"],
      toolArgs: {
        search_images: args => textIncludes(args.query, "mountain"),
      },
    },
  },
  {
    id: "insert-image",
    title: "Insert an image URL",
    category: "tool",
    prompt:
      "Add this image to the board at (600, 400): https://images.example.com/mountain-sunrise.jpg",
    expect: {
      tools: ["insert_image"],
      toolArgs: {
        insert_image: args => textIncludes(args.url, "mountain-sunrise"),
      },
    },
  },
  {
    id: "insert-icon",
    title: "Insert a vector icon",
    category: "tool",
    prompt: "Add a checkmark icon on the board at (250, 250).",
    expect: {
      tools: ["insert_icon"],
      toolArgs: { insert_icon: args => textIncludes(args.query, "check") },
    },
  },
  {
    id: "shell",
    title: "Run a shell command in the sandbox",
    category: "tool",
    prompt:
      "Run `git status` in the board's shell sandbox and tell me what changed.",
    expect: {
      tools: ["shell"],
      toolArgs: {
        shell: args => textIncludes(args.command, "git status"),
      },
    },
  },
  {
    id: "start-preview",
    title: "Start a preview server",
    category: "tool",
    prompt:
      "Start a static web server on port 8080 in the board's sandbox and give me a preview URL.",
    expect: {
      tools: ["start_preview"],
      toolArgs: { start_preview: args => args.port === 8080 },
    },
  },
  {
    id: "sprite-skill",
    title: "Load the Fly.io skill",
    category: "tool",
    prompt:
      "Before we work on Sprites, load the official Fly.io skill documentation.",
    expect: { tools: ["sprite_skill"] },
  },
  {
    id: "spawn-subagent",
    title: "Spawn a background subagent",
    category: "tool",
    prompt:
      "Start a background subagent to research whiteboard export formats while we keep working.",
    expect: { tools: ["spawn_subagent"] },
  },
  {
    id: "delegate-task",
    title: "Delegate a self-contained task",
    category: "tool",
    prompt:
      "Delegate a self-contained research task: compare PNG and PDF export constraints for whiteboards.",
    expect: { tools: ["delegate_task"] },
  },
  {
    id: "web-search",
    title: "Search the web",
    category: "tool",
    prompt:
      "Search the web for the latest WebGPU browser support and summarize the top result.",
    expect: {
      tools: ["web_search"],
      toolArgs: {
        web_search: args => textIncludes(args.query, "webgpu"),
      },
    },
  },
  {
    id: "web-fetch",
    title: "Fetch a URL",
    category: "tool",
    prompt:
      "Read https://example.com/launch-notes and tell me what it says about the launch date.",
    expect: {
      tools: ["web_fetch"],
      toolArgs: {
        web_fetch: args => textIncludes(args.url, "launch-notes"),
      },
    },
  },
];
