import type { IEvalScenario } from "../src/types";

export const SKILL_SCENARIOS: IEvalScenario[] = [
  {
    id: "board-content",
    title: "Plan content on the board",
    category: "skill",
    prompt:
      "Plan a product launch on the board with a title, three sticky notes for goals, and a text block for risks.",
    expect: {
      skill: "board-content",
      tools: ["edit_board"],
      actions: [{ type: "add_sticky" }, { type: "add_text" }],
    },
  },
  {
    id: "board-edges",
    title: "Connect two board objects",
    category: "skill",
    prompt:
      "Connect text-1 and rect-1 with a labeled arrow that says 'reviewed by'.",
    expect: {
      skill: "board-edges",
      tools: ["edit_board"],
      actions: [{ type: "add_connector" }],
    },
  },
  {
    id: "board-layout",
    title: "Align and group objects",
    category: "skill",
    prompt:
      "Align sticky-1 and rect-1 horizontally, group them together, and bring the group to the front.",
    expect: {
      skill: "board-layout",
      tools: ["edit_board"],
      actions: [{ type: "group_objects" }],
    },
  },
  {
    id: "board-style",
    title: "Restyle objects and title",
    category: "skill",
    prompt:
      "Restyle all sticky notes to a consistent color, center their text, and set the board title to 'Launch Plan'.",
    expect: {
      skill: "board-style",
      tools: ["edit_board"],
      actions: [{ type: "set_style" }, { type: "set_title" }],
    },
  },
  {
    id: "board-images",
    title: "Find and insert an image",
    category: "skill",
    prompt:
      "Using the board-images skill, find a mountain sunrise photo and place it on the board at (600, 200).",
    expect: {
      skill: "board-images",
      tools: ["search_images", "insert_image"],
      toolSequence: ["search_images", "insert_image"],
    },
  },
  {
    id: "board-images-generate",
    title: "Generate an image for the board",
    category: "skill",
    prompt:
      "Use the board-images workflow to generate a simple coffee shop logo and add it to the board.",
    expect: {
      skill: "board-images",
      tools: ["generate_image"],
      imageActions: [{ type: "add_image" }],
    },
  },
  {
    id: "board-memory",
    title: "Store a durable board decision",
    category: "skill",
    prompt:
      "Using the board-memory skill, store this durable decision for future conversations: the launch owner is Alice.",
    expect: {
      skill: "board-memory",
      tools: ["remember"],
    },
  },
  {
    id: "board-research",
    title: "Research and capture findings on the board",
    category: "skill",
    prompt:
      "Research current WebGPU browser support with web search, then summarize the findings in a sticky note on the board.",
    expect: {
      skill: "board-research",
      tools: ["web_search", "edit_board"],
      actions: [{ type: "add_sticky" }],
    },
  },
  {
    id: "board-computer",
    title: "Run a shell command for workspace work",
    category: "skill",
    prompt:
      "Use the board-computer workflow to run `ls -la` in the board workspace and report the files.",
    expect: {
      skill: "board-computer",
      tools: ["shell"],
    },
  },
  {
    id: "board-subagents",
    title: "Delegate work to a subagent",
    category: "skill",
    prompt: "Delegate a research task to a subagent and report the result.",
    expect: {
      skill: "board-subagents",
      tools: ["delegate_task"],
    },
  },
  {
    id: "board-comments",
    title: "Leave review comments",
    category: "skill",
    prompt:
      "Leave review comments on sticky-1 and rect-1 asking for clearer wording and alignment.",
    expect: {
      skill: "board-comments",
      tools: ["edit_board"],
      actions: [{ type: "add_comment" }],
    },
  },
];
