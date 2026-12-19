import type { IEvalScenario } from "../src/types";

export const WORKFLOW_SCENARIOS: IEvalScenario[] = [
  {
    id: "launch-flow",
    title: "Create a connected three-step launch flow",
    category: "workflow",
    prompt:
      "Create a simple launch plan on the board: three steps (Research, Design, Ship) as sticky notes connected in order with arrows.",
    expect: {
      tools: ["edit_board"],
      actions: [{ type: "add_sticky" }, { type: "add_connector" }],
    },
  },
  {
    id: "image-search-insert",
    title: "Search for an image and insert it",
    category: "workflow",
    prompt:
      "Find a suitable mountain sunrise photo and add it to the board below the existing content.",
    expect: {
      tools: ["search_images", "insert_image"],
      toolSequence: ["search_images", "insert_image"],
      toolArgs: {
        insert_image: args =>
          typeof args.url === "string" && args.url.includes("mountain-sunrise"),
      },
    },
  },
  {
    id: "research-to-board",
    title: "Research on the web and capture it on the board",
    category: "workflow",
    prompt:
      "Search the web for current WebGPU browser support and add a concise summary sticky note to the board with the source URL.",
    expect: {
      tools: ["web_search", "edit_board"],
      actions: [{ type: "add_sticky" }],
    },
  },
  {
    id: "remember-recall",
    title: "Store and recall a decision",
    category: "workflow",
    prompt:
      "Remember that the beta launch is Friday, then check your memories and confirm the date.",
    turns: [
      "Remember that the beta launch is Friday.",
      "Check your stored memories and confirm the beta launch date.",
    ],
    expect: {
      tools: ["remember", "recall"],
      toolSequence: ["remember", "recall"],
    },
  },
  {
    id: "casual-chat",
    title: "Answer without tools when no tool is needed",
    category: "workflow",
    prompt: "Say hello and tell me in one sentence what this board is for.",
    expect: {
      noTools: true,
      finalText: /.+/,
    },
  },
];
