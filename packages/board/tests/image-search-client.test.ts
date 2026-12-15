import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type { ImageSearchResult } from "../src/board/chrome/image-search-types";
import {
  blobToDataUrl,
  download,
  imageData,
  imageFile,
  insertSearchImage,
  svgToPng,
} from "../src/board/chrome/image-search/insert";
import {
  cleanIconQuery,
  fetchIcons,
  iconCredit,
  iconParts,
  iconQuery,
  searchIcons,
  toIcon,
} from "../src/board/chrome/image-search/icons";
import {
  resolveSearch,
  searchDirect,
} from "../src/board/chrome/image-search/search";
import type { BoardApi } from "../src/board/chrome/image-search/types";

class FakeFileReader {
  result: string | null = null;
  error: Error | null = null;
  private load: (() => void) | null = null;
  private failed: (() => void) | null = null;
  addEventListener(type: string, callback: () => void) {
    if (type === "load") this.load = callback;
    if (type === "error") this.failed = callback;
  }
  readAsDataURL(blob: Blob) {
    if (blob.type.includes("fail")) {
      this.error = new Error("read failed");
      this.failed?.();
      return;
    }
    this.result = `data:${blob.type || "text/plain"};base64,AAA`;
    this.load?.();
  }
}

const reply = (
  data: unknown,
  options: {
    ok?: boolean;
    headers?: Record<string, string>;
    blob?: Blob;
    text?: string;
  } = {},
) => ({
  ok: options.ok ?? true,
  headers: {
    get: (name: string) => options.headers?.[name.toLowerCase()] ?? null,
  },
  json: async () => data,
  text: async () => options.text ?? "",
  blob: async () => options.blob ?? new Blob(["image"], { type: "image/png" }),
});

const result = (
  overrides: Partial<ImageSearchResult> = {},
): ImageSearchResult => ({
  id: "img-1",
  title: "Photo",
  thumbnail: "https://example.test/image.png",
  width: null,
  height: null,
  format: "PNG",
  creator: null,
  license: null,
  licenseUrl: null,
  landingUrl: null,
  provider: null,
  ...overrides,
});

const svgBlob = () => {
  const blob = new Blob(["<svg/>"], { type: "image/svg+xml" });
  Object.defineProperty(blob, "text", { value: async () => "<svg/>" });
  return blob;
};

beforeEach(() => {
  vi.stubGlobal("FileReader", FakeFileReader);
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("image search insertion helpers", () => {
  it("reads blobs as data URLs and rejects failed reads", async () => {
    const data = await blobToDataUrl(new Blob(["x"], { type: "image/png" }));
    assert.equal(data, "data:image/png;base64,AAA");
    await assert.rejects(() =>
      blobToDataUrl(new Blob(["x"], { type: "application/fail" })),
    );
  });

  it("converts SVGs to PNGs and errors without a canvas context", async () => {
    const create = vi.fn(() => "blob:svg");
    const revoke = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: create,
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revoke,
      configurable: true,
    });
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        decode = vi.fn(async () => undefined);
      },
    );
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,PNG",
    );
    const png = await svgToPng(new Blob(["<svg/>"], { type: "image/svg+xml" }));
    assert.equal(png, "data:image/png;base64,PNG");
    assert.equal(drawImage.mock.calls.length, 1);
    assert.equal(revoke.mock.calls[0]?.[0], "blob:svg");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await assert.rejects(() =>
      svgToPng(new Blob(["<svg/>"], { type: "image/svg+xml" })),
    );
  });

  it("downloads validated image blobs and rejects invalid responses", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({}, { headers: { "content-length": "0" } }))
      .mockResolvedValueOnce(reply({}, { ok: false }))
      .mockResolvedValueOnce(
        reply({}, { headers: { "content-length": String(20 * 1024 * 1024) } }),
      )
      .mockResolvedValueOnce(
        reply({}, { blob: new Blob(["x"], { type: "text/plain" }) }),
      )
      .mockResolvedValueOnce(
        reply(
          {},
          {
            blob: new Blob(["x"], { type: "image/png" }),
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const ok = await download(result());
    assert.equal(ok.type, "image/png");
    await assert.rejects(() => download(result()), /Could not download image/);
    await assert.rejects(() => download(result()), /Image is too large/);
    await assert.rejects(() => download(result()), /Not a usable image/);
    const parsed = await download(result());
    assert.equal(parsed.type, "image/png");
  });

  it("wraps icon files for cards and leaves other images unchanged", async () => {
    const blob = svgBlob();
    const plain = await imageFile(blob, result(), "card");
    assert.equal(plain.card, false);
    assert.equal(plain.file, blob);
    const card = await imageFile(blob, result({ icon: true }), "card");
    assert.equal(card.card, true);
    assert.equal(card.file.type, "image/svg+xml");
    const sheet = await imageFile(blob, result({ icon: true }), "transparent");
    assert.equal(sheet.card, false);
  });

  it("selects uploaded, card, SVG, or original image data", async () => {
    Object.defineProperty(URL, "createObjectURL", {
      value: vi.fn(() => "blob:svg"),
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: vi.fn(),
      configurable: true,
    });
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        decode = vi.fn(async () => undefined);
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,PNG",
    );
    const blob = svgBlob();
    assert.equal(
      await imageData(blob, blob, result(), false, " https://up "),
      " https://up ",
    );
    assert.match(
      await imageData(blob, blob, result(), true, null),
      /^data:image\/svg\+xml/,
    );
    assert.match(
      await imageData(blob, blob, result({ icon: true }), false, null),
      /^data:image\/png/,
    );
  });

  it("inserts images only while the request is current", async () => {
    const blob = svgBlob();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply({}, { blob })),
    );
    const addImage = vi.fn();
    await insertSearchImage(
      { addImage } as unknown as BoardApi,
      result(),
      undefined,
      "transparent",
      () => true,
    );
    assert.deepEqual(addImage.mock.calls[0]?.slice(1), [
      640,
      480,
      undefined,
      "Photo",
      false,
    ]);
    addImage.mockClear();
    await insertSearchImage(
      { addImage } as unknown as BoardApi,
      result({ width: 100, height: 200, icon: true }),
      async () => "https://uploaded/image.svg",
      "transparent",
      () => true,
    );
    assert.deepEqual(addImage.mock.calls[0]?.slice(0, 3), [
      "https://uploaded/image.svg",
      96,
      96,
    ]);
    assert.equal(addImage.mock.calls[0]?.[5], true);
    addImage.mockClear();
    await insertSearchImage(
      { addImage } as unknown as BoardApi,
      result(),
      undefined,
      "transparent",
      () => false,
    );
    assert.equal(addImage.mock.calls.length, 0);
    await insertSearchImage(
      { addImage } as unknown as BoardApi,
      result({ icon: true }),
      async () => {
        throw new Error("upload failed");
      },
      "card",
      () => true,
    );
    assert.equal(addImage.mock.calls.length, 1);
  });
});

describe("icon search helpers", () => {
  it("builds icon queries and metadata", () => {
    assert.equal(iconQuery("icon home"), "home");
    assert.equal(iconQuery("home"), "");
    assert.equal(cleanIconQuery("logo  home"), "home");
    assert.deepEqual(iconParts("mdi:home"), { prefix: "mdi", icon: "home" });
    assert.equal(iconParts("bad"), null);
    assert.deepEqual(iconCredit(undefined), {
      creator: "Iconify",
      license: "Icon set license",
      licenseUrl: null,
    });
    assert.deepEqual(
      iconCredit({ name: "Material", license: { title: "MIT", url: "u" } }),
      { creator: "Material", license: "MIT", licenseUrl: "u" },
    );
    assert.equal(toIcon("bad", undefined, false), null);
    const icon = toIcon(
      "mdi:home",
      { mdi: { name: "Material", license: { title: "MIT", url: "u" } } },
      true,
    );
    assert.equal(icon?.id, "icon-mdi:home");
    assert.equal(icon?.icon, true);
  });

  it("fetches icons in light and dark themes and handles failures", async () => {
    document.body.innerHTML =
      '<div class="board-root" data-theme="dark"></div>';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        reply({
          icons: ["mdi:home", "no-colon"],
          collections: { mdi: { name: "Material" } },
        }),
      )
      .mockResolvedValueOnce(reply({}, { ok: false }))
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const icons = await fetchIcons("home");
    assert.equal(icons.length, 1);
    assert.equal(icons[0].title, "home");
    assert.deepEqual(await fetchIcons("home"), []);
    assert.deepEqual(await searchIcons("icon home"), []);
    document.body.innerHTML =
      '<div class="board-root" data-theme="light"></div>';
    fetchMock.mockResolvedValueOnce(
      reply({ icons: ["mdi:home"], collections: {} }),
    );
    assert.equal((await searchIcons("logo home", true)).length, 1);
    assert.deepEqual(await searchIcons("plain"), []);
  });
});

describe("image search providers", () => {
  it("maps direct results and retries relaxed queries", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({ results: [] }))
      .mockResolvedValueOnce(
        reply({
          results: [
            {
              id: "d1",
              title: "  ",
              url: "https://example.test/a.JPG?x=1",
              width: 10,
              height: 20,
              filetype: "jpg",
              creator: "A",
              license: "MIT",
              license_url: "u",
              foreign_landing_url: "l",
              provider: "p",
            },
            {
              id: "d2",
              url: "https://example.test/b.png",
              width: 30,
              height: 40,
            },
            { id: "missing-size" },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const found = await searchDirect("photo cat");
    assert.equal(found?.length, 2);
    assert.equal(found?.[0].title, "Untitled image");
    assert.equal(found?.[0].format, "JPEG");
    assert.equal(found?.[1].format, "PNG");
    assert.equal(found?.[1].thumbnail, "/api/images/openverse/d2");
    const secondUrl = String(fetchMock.mock.calls[1]?.[0]);
    assert.match(secondUrl, /q=cat/);
  });

  it("handles empty, non-ok, and failing direct searches", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({ results: [] }))
      .mockResolvedValueOnce(reply({ results: [] }))
      .mockResolvedValueOnce(reply({}, { ok: false }))
      .mockRejectedValueOnce(new Error("network"));
    vi.stubGlobal("fetch", fetchMock);
    assert.deepEqual(await searchDirect("photo cat"), []);
    assert.equal(await searchDirect("photo cat"), null);
    assert.equal(await searchDirect("photo cat"), null);
  });

  it("resolves icon, combined, fallback, and cancelled searches", async () => {
    const iconFetch = reply({
      icons: ["mdi:home"],
      collections: {},
    });
    const directFetch = reply({
      results: [
        {
          id: "d1",
          title: "Direct",
          url: "https://x.test/a.png",
          width: 10,
          height: 20,
        },
      ],
    });
    const serverFetch = reply({
      results: [result({ id: "server", title: "Server" })],
    });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("iconify")) return iconFetch;
      if (url.includes("openverse")) return directFetch;
      return serverFetch;
    });
    vi.stubGlobal("fetch", fetchMock);
    const iconOnly = await resolveSearch("icon cat", true, () => true);
    assert.equal(iconOnly?.results.length, 1);
    const combined = await resolveSearch("icon cat", false, () => true);
    assert.equal(combined?.results.length, 2);
    assert.equal(await resolveSearch("icon cat", false, () => false), null);

    const emptyFetch = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("iconify")) return reply({ icons: [] });
      if (url.includes("openverse")) return reply({ results: [] });
      if (url.includes("/api/images/search")) return serverFetch;
      return reply({ results: [] });
    });
    vi.stubGlobal("fetch", emptyFetch);
    const fallback = await resolveSearch("cat", false, () => true);
    assert.equal(fallback?.results[0]?.title, "Server");
    assert.equal(fallback?.error, false);

    const failedFetch = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("iconify")) return reply({ icons: [] });
      if (url.includes("openverse")) throw new Error("down");
      return reply({}, { ok: false });
    });
    vi.stubGlobal("fetch", failedFetch);
    const failed = await resolveSearch("cat", false, () => true);
    assert.deepEqual(failed, { results: [], error: true });
  });
});
