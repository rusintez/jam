import type { ToolRegistration } from "@earendil-works/pi-durable";
import { createRegistry } from "@earendil-works/pi-durable";
import { webSearchTool } from "agents/websearch/pi";
import { webFetchTool } from "agents/webfetch/pi";
import { skills as piSkills } from "agents/harness/pi";
import * as agentSkills from "agents/skills";
import {
  BOARD_SKILLS,
  SYSTEM_PROMPT,
  createAgentTools,
  type IToolHost,
} from "@uikit/api/agent/eval-surface";
import {
  zAgentActions,
  type IAgentAction,
  type IBoardSnapshot,
} from "@uikit/protocol";
import { fixtureBoard } from "./board-fixture";
import type { IEvalAttachment, IEvalScenario } from "./types";

export type IEvalToolState = {
  board: IBoardSnapshot;
  selected: string[];
  viewport: [number, number, number];
  actions: IAgentAction[];
  imageActions: IAgentAction[];
  attachments: IEvalAttachment[];
  mockToolError?: { tool: string; message: string };
  storedAssets: {
    key: string;
    mimeType: string;
    bytes: number;
    signature: string;
  }[];
  objects: Map<string, { bytes: Uint8Array; mimeType: string }>;
  memories: { id: string; text: string; tags: string }[];
};

type ITextResult = {
  output: { type: "text"; text: string }[];
  isError?: boolean;
};

const textResult = (text: string, isError = false): ITextResult => ({
  output: [{ type: "text", text }],
  ...(isError ? { isError: true } : {}),
});

const proposalActions = (args: unknown): unknown => {
  if (!args || typeof args !== "object" || !("actions" in args)) {
    return undefined;
  }
  return args.actions;
};

const propose = (state: IEvalToolState, args: unknown): ITextResult => {
  const parsed = zAgentActions.safeParse(proposalActions(args));
  if (!parsed.success) {
    return textResult(
      "Invalid action proposal. Use only the documented action fields.",
    );
  }
  state.actions.push(...parsed.data);
  const total = state.actions.length;
  const count = parsed.data.length;
  return textResult(
    `Queued ${count} board edit${count === 1 ? "" : "s"}; ${total} total queued this turn. Actions apply after the turn ends, so board reads will not show them yet. Continue with the next batch and do not retry queued edits.`,
  );
};

const remember = (state: IEvalToolState, args: Record<string, unknown>) => {
  const text = String(args.text ?? "").trim();
  if (!text) return textResult("Memory text is required.");
  const id = `eval-memory-${state.memories.length + 1}`;
  state.memories.push({ id, text, tags: String(args.tags ?? "") });
  return textResult(`Remembered as ${id}.`);
};

const recall = (state: IEvalToolState, args: Record<string, unknown>) => {
  const query = String(args.query ?? "").toLowerCase();
  const memories = state.memories.filter(memory =>
    `${memory.text} ${memory.tags}`.toLowerCase().includes(query),
  );
  return textResult(JSON.stringify({ memories }));
};

const mockExecutors: Readonly<
  Record<
    string,
    (args: Record<string, unknown>, state: IEvalToolState) => ITextResult
  >
> = {
  search_images: args =>
    textResult(
      JSON.stringify({
        results: [
          {
            title: "Mountain sunrise",
            thumbnail: "https://images.example.com/mountain-sunrise.jpg",
            width: 1200,
            height: 800,
            creator: "Eval Photographer",
            license: "CC0",
          },
        ],
        query: args.query,
      }),
    ),
  generate_image: (args, state) => {
    const x = Number(args.x ?? 100);
    const y = Number(args.y ?? 100);
    state.imageActions.push({
      type: "add_image",
      src: "/api/assets/eval-doc/mock-generated-image",
      alt: typeof args.alt === "string" ? args.alt : "Generated image",
      x,
      y,
      width: 512,
      height: 512,
    });
    return textResult(
      `Generated 1 image (1024x1024 image/png) and added it at (${x}, ${y}).`,
    );
  },
  insert_image: args =>
    textResult(
      `Stored image and added it at (${args.x ?? 100}, ${args.y ?? 100}).`,
    ),
  insert_icon: args =>
    textResult(
      `Inserted icon for "${args.query ?? "icon"}" at (${args.x ?? 100}, ${args.y ?? 100}).`,
    ),
  shell: args => {
    const command = String(args.command ?? "");
    const stdout = command.includes("ls")
      ? "total 8\ndrwxr-xr-x 2 sprite sprite 4096 Dec 19 05:00 .\ndrwxr-xr-x 3 root root 4096 Dec 19 05:00 ..\n-rw-r--r-- 1 sprite sprite 123 Dec 19 05:00 README.md\n"
      : command.includes("git status")
        ? "On branch main\nnothing to commit, working tree clean\n"
        : "eval-ok\n";
    return textResult(JSON.stringify({ exitCode: 0, stdout, stderr: "" }));
  },
  start_preview: args =>
    textResult(
      `Preview started at http://localhost:5173/api/docs/eval-doc/preview/${args.port ?? 8080}/ (background process; first load may take a moment).`,
    ),
  sprite_skill: args =>
    textResult(
      `Sprite skill ${args.name ?? "fly"}${args.reference ? `/${args.reference}` : ""}: fixture documentation.`,
    ),
  board_comments: () =>
    textResult(
      JSON.stringify({
        threads: [
          {
            id: "thread-1",
            x: 180,
            y: 180,
            objectId: "sticky-1",
            resolvedAt: null,
            messages: [
              {
                body: "Can we confirm the Friday launch date?",
                authorId: "reviewer",
                createdAt: 1,
              },
            ],
          },
        ],
      }),
    ),
  remember: (args, state) => remember(state, args),
  recall: (args, state) => recall(state, args),
};

const overrideTools = (
  tools: ToolRegistration[],
  state: IEvalToolState,
  liveImage = false,
): ToolRegistration[] =>
  tools.map(tool => {
    const mock = mockExecutors[tool.name];
    if (state.mockToolError?.tool === tool.name) {
      const message = state.mockToolError.message;
      return {
        ...tool,
        execute: async () => textResult(message, true),
      };
    }
    if (!mock || (liveImage && tool.name === "generate_image")) return tool;
    return {
      ...tool,
      execute: async args => {
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          return mock({}, state);
        }
        return mock(args as Record<string, unknown>, state);
      },
    };
  });

const fakeSearchSource = {
  search: async (request: { query: string }) => ({
    items: [
      {
        title: "WebGPU browser support status",
        url: "https://example.com/webgpu-support",
        description:
          "WebGPU is supported in current Chrome, Edge, Firefox, and Safari releases.",
      },
      {
        title: "Launch notes",
        url: "https://example.com/launch-notes",
        description: "The beta launch is scheduled for Friday.",
      },
    ],
    metadata: {
      query: request.query,
      requestId: "eval-search",
      latencyMs: 1,
    },
  }),
};

const fakeFetchSource = {
  fetch: async (request: { url: string }) => ({
    url: request.url,
    finalUrl: request.url,
    status: 200,
    contentType: "text/html",
    via: "text" as const,
    content:
      "Launch notes\n\nThe launch is scheduled for Friday. Source: internal planning.",
    totalChars: 76,
    title: "Launch notes",
    headers: { "content-type": "text/html" },
    bytes: 76,
    redirects: [],
  }),
};

const hexSignature = (bytes: Uint8Array) =>
  Array.from(bytes.subarray(0, 8), byte =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

const createMemoryBucket = (state: IEvalToolState) => {
  const bucket = {
    put: async (
      key: string,
      body: unknown,
      options?: { httpMetadata?: { contentType?: string } },
    ) => {
      const bytes =
        body instanceof Uint8Array
          ? body
          : new Uint8Array(await new Response(body as BodyInit).arrayBuffer());
      const mimeType =
        options?.httpMetadata?.contentType ?? "application/octet-stream";
      state.objects.set(key, { bytes, mimeType });
      state.storedAssets.push({
        key,
        mimeType,
        bytes: bytes.byteLength,
        signature: hexSignature(bytes),
      });
    },
    get: async (key: string) => {
      const stored = state.objects.get(key);
      if (!stored) return null;
      return {
        size: stored.bytes.byteLength,
        httpMetadata: { contentType: stored.mimeType },
        arrayBuffer: async () => stored.bytes.buffer,
      };
    },
  };
  return bucket as unknown as IToolHost["env"]["BUCKET"];
};

const createHost = (state: IEvalToolState, env: IToolHost["env"]): IToolHost =>
  ({
    env,
    docId: () => "eval-doc",
    sql: () => {
      throw new Error("SQL is not available in evals");
    },
    currentBoard: async () => state.board,
    boardRev: () => 1,
    pendingActions: () => state.actions,
    sense: () => ({ selected: state.selected, viewport: state.viewport }),
    canEdit: () => true,
    attachments: () => state.attachments,
    onImageAction: (action: IAgentAction) => state.imageActions.push(action),
    propose: (args: unknown) => propose(state, args),
    spawn: async () => textResult("Spawned background subagent: eval task."),
    delegate: async () => textResult("Delegated task result: eval complete."),
  }) as unknown as IToolHost;

export const createEvalToolState = (
  scenario: Pick<
    IEvalScenario,
    "board" | "selected" | "viewport" | "attachments" | "mockToolError"
  >,
): IEvalToolState => ({
  board: scenario.board ?? fixtureBoard(),
  selected: [...(scenario.selected ?? [])],
  viewport: scenario.viewport
    ? ([...scenario.viewport] as [number, number, number])
    : [0, 0, 1],
  actions: [],
  imageActions: [],
  attachments: [...(scenario.attachments ?? [])],
  mockToolError: scenario.mockToolError,
  storedAssets: [],
  objects: new Map(),
  memories: [],
});

export const createEvalRegistry = async (
  state: IEvalToolState,
  options: { liveImage?: boolean } = {},
) => {
  const liveImage = options.liveImage === true;
  const env = (liveImage
    ? {
        BUCKET: createMemoryBucket(state),
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      }
    : {}) as unknown as IToolHost["env"];
  const boardTools = overrideTools(
    createAgentTools(createHost(state, env)),
    state,
    liveImage,
  );
  const webTools = [
    webSearchTool({ source: fakeSearchSource, limit: 5, timeoutMs: 1_000 }),
    webFetchTool({ source: fakeFetchSource, timeoutMs: 1_000 }),
  ];
  const skillExtension = await piSkills([
    agentSkills.manifest({ id: "board-skills", skills: BOARD_SKILLS }),
  ]);
  const registry = createRegistry();
  registry.install({ name: "web", tools: webTools });
  registry.install({
    name: "board",
    sections: [{ key: "preamble", render: () => SYSTEM_PROMPT, tag: false }],
    tools: boardTools,
  });
  registry.install(skillExtension);
  return registry;
};

export const evalCatalogNames = async () => {
  const state = createEvalToolState({});
  const registry = await createEvalRegistry(state);
  return {
    tools: registry
      .snapshot()
      .tools()
      .map(entry => entry.tool.name)
      .toSorted(),
    skills: BOARD_SKILLS.map(skill => skill.name).toSorted(),
  };
};
