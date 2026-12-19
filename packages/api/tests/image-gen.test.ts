import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import type { IBoardSnapshot } from "@uikit/protocol";
import type { Env } from "../src/env";
import {
  fitDisplaySize,
  generateImage,
  ImageGenError,
  parseImageGenInput,
} from "../src/image-gen";
import { buildInteractionBody } from "../src/image-gen/request";
import {
  imageDimensions,
  parseInteractionResponse,
} from "../src/image-gen/response";
import { generateImageResult } from "../src/agent/tools/image-gen";

const pngBytes = (width = 64, height = 32) => {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
};

const jpegBytes = () => {
  const bytes = new Uint8Array(24);
  bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x03]);
  return bytes;
};

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

const interactionJson = (bytes = pngBytes()) => ({
  id: "interaction-1",
  status: "completed",
  steps: [
    { type: "thought", content: [{ type: "text", text: "thinking" }] },
    {
      type: "model_output",
      content: [
        { type: "text", text: "Here is your image." },
        { type: "image", mime_type: "image/png", data: b64(bytes) },
      ],
    },
  ],
});

const fakeBucket = (objects = new Map<string, Uint8Array>()) => {
  const puts: { key: string; body: Uint8Array; type?: string }[] = [];
  const bucket = {
    put: async (
      key: string,
      body: Uint8Array,
      options?: { httpMetadata?: { contentType?: string } },
    ) => {
      puts.push({ key, body, type: options?.httpMetadata?.contentType });
    },
    get: async (key: string) => {
      const bytes = objects.get(key);
      return bytes
        ? {
            size: bytes.byteLength,
            httpMetadata: { contentType: "image/png" },
            arrayBuffer: async () => bytes.buffer,
          }
        : null;
    },
  };
  return { bucket: bucket as unknown as Env["BUCKET"], puts };
};

const fakeResponse = (json: unknown, status = 200) =>
  new Response(JSON.stringify(json), {
    status,
    headers: { "content-type": "application/json" },
  });

const envWith = (
  bucket: Env["BUCKET"],
  key = "test-key",
  workspaces?: Env["WORKSPACES"],
) =>
  ({
    BUCKET: bucket,
    WORKSPACES: workspaces,
    GEMINI_API_KEY: key,
  }) as unknown as Env;

const safetyFetch = async () =>
  fakeResponse({ error: { message: "Safety policy blocked" } }, 400);

describe("image-gen input", () => {
  it("parses valid input and rejects invalid fields", () => {
    const valid = parseImageGenInput({
      prompt: "A banana icon",
      x: 10,
      y: 20,
      imageSize: "2K",
      transparent: true,
    });
    assert.equal(valid.input?.prompt, "A banana icon");
    assert.equal(
      parseImageGenInput({ prompt: "", x: 0, y: 0 }).error !== undefined,
      true,
    );
    assert.equal(
      parseImageGenInput({ prompt: "x", x: 0 }).error !== undefined,
      true,
    );
  });
});

describe("image-gen request", () => {
  it("builds text-only and reference requests", () => {
    const body = buildInteractionBody({
      prompt: "A banana icon",
      aspectRatio: "16:9",
      imageSize: "4K",
    });
    assert.equal(body.input, "A banana icon");
    const format = body.response_format;
    assert.equal(format?.mime_type, "image/jpeg");
    assert.equal(format?.aspect_ratio, "16:9");
    const withRef = buildInteractionBody({
      prompt: "Make it blue",
      aspectRatio: "1:1",
      imageSize: "1K",
      transparent: true,
      references: [{ id: "i1", mimeType: "image/png", data: "abc" }],
    });
    assert.ok(Array.isArray(withRef.input));
    assert.equal(withRef.response_format?.mime_type, "image/png");
    assert.equal(withRef.response_format?.background, "transparent");
  });

  it("rejects transparent JPEG requests", () => {
    assert.throws(
      () =>
        buildInteractionBody({
          prompt: "x",
          aspectRatio: "1:1",
          imageSize: "1K",
          transparent: true,
          mimeType: "image/jpeg",
        }),
      /Transparent images require image\/png/,
    );
  });
});

describe("image-gen output limits", () => {
  it("limits PNG output at 4K and 8K", () => {
    for (const imageSize of ["4K", "8K"] as const) {
      assert.throws(
        () =>
          buildInteractionBody({
            prompt: "x",
            aspectRatio: "1:1",
            imageSize,
            mimeType: "image/png",
          }),
        /PNG output is limited to 1K or 2K/,
      );
      assert.doesNotThrow(() =>
        buildInteractionBody({
          prompt: "x",
          aspectRatio: "1:1",
          imageSize,
        }),
      );
    }
  });
});

describe("image-gen response parsing", () => {
  it("reads PNG and JPEG dimensions", () => {
    assert.deepEqual(imageDimensions(pngBytes(64, 32)), {
      width: 64,
      height: 32,
    });
    assert.deepEqual(imageDimensions(jpegBytes()), { width: 3, height: 2 });
  });

  it("parses images and ignores thought steps", () => {
    const result = parseInteractionResponse(interactionJson());
    assert.equal(result.images.length, 1);
    assert.equal(result.images[0]?.width, 64);
    assert.equal(result.images[0]?.height, 32);
    assert.equal(result.text, "Here is your image.");
    assert.equal(result.interactionId, "interaction-1");
  });

  it("maps provider errors and missing images", () => {
    assert.throws(
      () => parseInteractionResponse({ error: { message: "bad" } }),
      /bad/,
    );
    assert.throws(
      () => parseInteractionResponse({ status: "completed", steps: [] }),
      /did not return an image/,
    );
  });
});

describe("image-gen service", () => {
  it("requests, parses, and stores an image", async () => {
    const { bucket, puts } = fakeBucket();
    const fetchMock = vi.fn(async () => fakeResponse(interactionJson()));
    const result = await generateImage(
      envWith(bucket),
      "doc-1",
      { prompt: "Banana", x: 10, y: 20 },
      null,
      { fetch: fetchMock },
    );
    assert.equal(result.images.length, 1);
    assert.match(result.images[0]?.url ?? "", /^\/api\/assets\/doc-1\//);
    assert.equal(puts.length, 1);
    assert.equal(puts[0]?.type, "image/png");
    const request = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    assert.equal(request[0].includes("/interactions"), true);
  });

  it("fails clearly when the key is missing or the API rejects", async () => {
    const { bucket } = fakeBucket();
    await assert.rejects(
      () =>
        generateImage(
          envWith(bucket, ""),
          "doc-1",
          { prompt: "Banana", x: 0, y: 0 },
          null,
        ),
      /not configured/,
    );
    await assert.rejects(
      () =>
        generateImage(
          envWith(bucket),
          "doc-1",
          { prompt: "Banana", x: 0, y: 0 },
          null,
          { fetch: safetyFetch as typeof fetch },
        ),
      (error: unknown) =>
        error instanceof ImageGenError && error.code === "safety_blocked",
    );
  });
});

describe("image-gen composer attachment references", () => {
  it("loads composer attachment references", async () => {
    const workspaces = fakeBucket(
      new Map([["agent/doc-1/att-1", pngBytes()]]),
    ).bucket;
    const { bucket, puts } = fakeBucket();
    let requested: { input?: unknown } = {};
    const fetchMock = async (_url: string, init?: RequestInit) => {
      requested = JSON.parse(String(init?.body ?? "{}")) as { input?: unknown };
      return fakeResponse(interactionJson());
    };
    await generateImage(
      envWith(bucket, "test-key", workspaces),
      "doc-1",
      {
        prompt: "Watercolor",
        x: 0,
        y: 0,
        referenceAttachmentIds: ["att-1"],
      },
      null,
      {
        fetch: fetchMock as typeof fetch,
        attachments: [
          { id: "att-1", name: "logo.png", mime: "image/png", size: 100 },
        ],
      },
    );
    assert.ok(Array.isArray(requested.input));
    assert.equal(puts.length, 1);
  });
});

describe("image-gen board references", () => {
  it("loads reference images from board assets", async () => {
    const objects = new Map([["docs/doc-1/asset-1", pngBytes()]]);
    const { bucket, puts } = fakeBucket(objects);
    const board = {
      doc: {
        version: 1,
        title: "B",
        objects: {
          "image-1": {
            id: "image-1",
            kind: "image",
            text: "",
            html: '<img src="/api/assets/doc-1/asset-1" alt="ref" />',
            color: "shape-white",
          },
        },
        connectors: [],
        sizes: {},
        order: ["image-1"],
      },
      positions: {},
    } as IBoardSnapshot;
    let requested: { input?: unknown } = {};
    const fetchMock = async (_url: string, init?: RequestInit) => {
      requested = JSON.parse(String(init?.body ?? "{}")) as { input?: unknown };
      return fakeResponse(interactionJson());
    };
    await generateImage(
      envWith(bucket),
      "doc-1",
      { prompt: "Blue", x: 0, y: 0, referenceIds: ["image-1"] },
      board,
      { fetch: fetchMock as typeof fetch },
    );
    assert.ok(Array.isArray(requested.input));
    assert.equal(puts.length, 1);
  });
});

describe("image-gen display sizing", () => {
  it("sizes display output from aspect ratio", () => {
    assert.deepEqual(fitDisplaySize(1024, 512), { width: 512, height: 256 });
    assert.deepEqual(fitDisplaySize(1000, 500, 300), {
      width: 300,
      height: 150,
    });
  });
});

describe("generate_image tool success", () => {
  it("emits add_image actions for generated images", async () => {
    const { bucket } = fakeBucket();
    const fetchMock = vi.fn(async () => fakeResponse(interactionJson()));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const result = await generateImageResult(
        envWith(bucket),
        "doc-1",
        true,
        { prompt: "Banana", x: 100, y: 120 },
        null,
      );
      assert.equal(result.result.isError, undefined);
      assert.equal(result.actions[0]?.type, "add_image");
      assert.match(
        result.result.output?.[0]?.text
          ? String(result.result.output[0].text)
          : "",
        /Generated 1 image/,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("generate_image tool errors", () => {
  it("rejects viewers and malformed arguments", async () => {
    const { bucket } = fakeBucket();
    const denied = await generateImageResult(
      envWith(bucket),
      "doc-1",
      false,
      { prompt: "Banana", x: 0, y: 0 },
      null,
    );
    assert.equal(denied.result.isError, true);
    const invalid = await generateImageResult(
      envWith(bucket),
      "doc-1",
      true,
      { prompt: "" },
      null,
    );
    assert.equal(invalid.result.isError, true);
  });

  it("returns errors without image actions on missing key or safety block", async () => {
    const { bucket } = fakeBucket();
    const missing = await generateImageResult(
      envWith(bucket, ""),
      "doc-1",
      true,
      { prompt: "Banana", x: 0, y: 0 },
      null,
    );
    assert.equal(missing.result.isError, true);
    assert.equal(missing.actions.length, 0);
    vi.stubGlobal("fetch", safetyFetch);
    try {
      const blocked = await generateImageResult(
        envWith(bucket),
        "doc-1",
        true,
        { prompt: "Banana", x: 0, y: 0 },
        null,
      );
      assert.equal(blocked.result.isError, true);
      assert.equal(blocked.actions.length, 0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
