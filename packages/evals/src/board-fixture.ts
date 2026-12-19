import type { IBoardSnapshot } from "@uikit/protocol";

const OBJECTS: IBoardSnapshot["doc"]["objects"] = {
  "sticky-1": {
    id: "sticky-1",
    kind: "sticky",
    text: "Launch plan: ship the beta by Friday. Owner: Alice.",
    color: "sticker-yellow",
  },
  "rect-1": {
    id: "rect-1",
    kind: "rect",
    text: "API service",
    color: "shape-blue-tint",
  },
  "text-1": {
    id: "text-1",
    kind: "text",
    text: "Design review notes: keep the onboarding short.",
    color: "shape-white",
    textColor: "lavender",
  },
  "code-1": {
    id: "code-1",
    kind: "text",
    text: "const status = 'ready';\nconsole.log(status);",
    html: "<pre><code class=\"language-typescript\">const status = 'ready';\nconsole.log(status);</code></pre>",
    color: "shape-white",
  },
  "image-1": {
    id: "image-1",
    kind: "image",
    text: "",
    html: '<img src="/api/assets/eval-doc/image-1" alt="Team photo" />',
    color: "shape-white",
  },
};

const POSITIONS: IBoardSnapshot["positions"] = {
  "sticky-1": { x: 120, y: 120 },
  "rect-1": { x: 420, y: 120 },
  "text-1": { x: 120, y: 380 },
  "code-1": { x: 120, y: 500 },
  "image-1": { x: 700, y: 120 },
};

const SIZES: IBoardSnapshot["doc"]["sizes"] = {
  "sticky-1": { width: 220, height: 220 },
  "rect-1": { width: 240, height: 120 },
  "text-1": { width: 320, height: 48 },
  "code-1": { width: 340, height: 120 },
  "image-1": { width: 320, height: 240 },
};

export const fixtureBoard = (): IBoardSnapshot => ({
  doc: {
    version: 1,
    title: "Launch plan",
    objects: structuredClone(OBJECTS),
    connectors: [
      {
        id: "edge-1",
        from: { objectId: "sticky-1", side: "e" },
        to: { objectId: "rect-1", side: "w" },
        join: "straight",
        end: "arrow",
        label: "depends on",
      },
    ],
    sizes: structuredClone(SIZES),
    order: Object.keys(OBJECTS),
  },
  positions: structuredClone(POSITIONS),
});
