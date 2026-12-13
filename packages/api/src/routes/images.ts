import { Hono } from "hono";
import type { AppEnv } from "../env";
import { imageHeaders } from "../image-headers";
import { isWikimediaUrl, isWikimediaSource } from "../image-url";
import { searchImages } from "../images";

const iconTint = (value: string | undefined) =>
  /^#[0-9a-f]{6}$/i.test(value ?? "")
    ? `?color=${encodeURIComponent(value ?? "")}`
    : "";

export const imageRoutes = new Hono<AppEnv>()
  .get("/api/images/search", async c => {
    const query = c.req.query("q")?.trim() ?? "";
    if (!query || query.length > 160) {
      return c.json({ error: "A search query is required" }, 400);
    }
    const results = await searchImages(query);
    if (results === null) {
      return c.json({ error: "Image search is unavailable" }, 502);
    }
    return c.json({ results });
  })
  .get("/api/images/iconify/:prefix/:name", async c => {
    const prefix = c.req.param("prefix");
    const name = c.req.param("name");
    if (
      !/^[a-z0-9-]+$/i.test(prefix) ||
      !/^[a-z0-9-]+$/i.test(name) ||
      prefix.length > 60 ||
      name.length > 100
    ) {
      return c.json({ error: "Invalid icon id" }, 400);
    }
    const tint = iconTint(c.req.query("color"));
    const response = await fetch(
      `https://api.iconify.design/${prefix}/${name}.svg${tint}`,
      { headers: { Accept: "image/svg+xml", "User-Agent": "uikit-board" } },
    );
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Icon unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  })
  .get("/api/images/wikimedia", async c => {
    const source = c.req.query("src");
    if (!source) return c.json({ error: "Missing image source" }, 400);
    if (!isWikimediaSource(source)) {
      return c.json({ error: "Invalid image source" }, 400);
    }
    const url = new URL(source);
    const response = await fetch(url, {
      headers: { Accept: "image/*", "User-Agent": "uikit-board" },
    });
    if (!isWikimediaUrl(response.url || url)) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  })
  .get("/api/images/openverse/:id", async c => {
    const id = c.req.param("id");
    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      return c.json({ error: "Invalid image id" }, 400);
    }
    const response = await fetch(
      `https://api.openverse.org/v1/images/${encodeURIComponent(id)}/thumb/`,
      { headers: { Accept: "image/*", "User-Agent": "uikit-board" } },
    );
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  });
