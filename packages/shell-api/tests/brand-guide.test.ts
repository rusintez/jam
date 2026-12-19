import assert from "node:assert/strict";
import { it } from "vitest";
import { analyzeSite } from "../src/style-guides/brand-extract";
import { buildBrandStyleGuide } from "../src/style-guides/brand-guide";
import {
  normalizeColor,
  pickForeground,
} from "../src/style-guides/brand-colors";
import { buildBrandGuideFromUrl } from "../src/style-guides/from-url";
import {
  captureSite,
  normalizeSiteUrl,
  type ISiteFetcher,
} from "../src/style-guides/site-capture";

const SITE_HTML = `<!doctype html>
<html>
  <head>
    <title>Acme — Better tools</title>
    <meta property="og:site_name" content="Acme" />
    <meta name="description" content="Acme builds <script>alert(1)</script> tools &#96;for&#96; modern teams." />
    <meta name="theme-color" content="#0f766e" />
    <meta property="og:image" content="https://acme.example/og.png" />
    <link rel="stylesheet" href="/site.css" />
    <style>:root { --font-body: "Inter", sans-serif; --font-heading: "Sora", sans-serif; --radius-md: 10px; --color-background: #ffffff; --color-text: #111827; }</style>
  </head>
  <body><main>Acme</main></body>
</html>`;

const SITE_CSS = `:root {
  --color-primary: #0f766e;
  --color-secondary: #1e293b;
}
body { background-color: #ffffff; color: #111827; font-family: "Inter", sans-serif; }
.btn { background: #0f766e; border: 1px solid #0f766e; border-radius: 10px; }
`;

const fakeFetcher =
  (calls: string[]): ISiteFetcher =>
  async (url, init) => {
    calls.push(url);
    if (url.endsWith("/site.css")) {
      return new Response(SITE_CSS, {
        status: 200,
        headers: { "content-type": "text/css" },
      });
    }
    if (init?.redirect === "manual") {
      return new Response(SITE_HTML, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    return new Response("no", { status: 404 });
  };

it("normalizes public site URLs and rejects unsafe targets", () => {
  assert.equal(normalizeSiteUrl("acme.com").toString(), "https://acme.com/");
  assert.equal(
    normalizeSiteUrl("https://acme.com/about#team").toString(),
    "https://acme.com/about",
  );
  for (const input of [
    "",
    "ftp://acme.com",
    "http://localhost:3000",
    "http://127.0.0.1",
    "http://10.0.0.5",
    "http://192.168.1.4",
    "http://[::1]",
    "https://user:pass@acme.com",
  ]) {
    assert.throws(() => normalizeSiteUrl(input), Error, input);
  }
});

it("captures HTML and linked stylesheets while following safe redirects", async () => {
  const calls: string[] = [];
  const fetcher: ISiteFetcher = async (url, init) => {
    calls.push(url);
    if (url === "https://acme.com/") {
      return new Response(null, {
        status: 301,
        headers: { location: "/home" },
      });
    }
    return fakeFetcher(calls)(url, init);
  };
  const capture = await captureSite("https://acme.com", fetcher);
  assert.equal(capture.url, "https://acme.com/home");
  assert.match(capture.html, /Acme/);
  assert.match(capture.css, /--color-primary/);
  assert.deepEqual(capture.warnings, []);
  assert.equal(calls.includes("https://acme.com/site.css"), true);
});

const nonHtmlFetcher: ISiteFetcher = async () =>
  new Response("hello", {
    status: 200,
    headers: { "content-type": "text/plain" },
  });

const offlineFetcher: ISiteFetcher = async () => {
  throw new TypeError("offline");
};

const privateRedirectFetcher: ISiteFetcher = async () =>
  new Response(null, {
    status: 302,
    headers: { location: "http://127.0.0.1/" },
  });

it("rejects non-HTML responses, unreachable sites, and private redirects", async () => {
  await assert.rejects(
    () => captureSite("https://acme.com", nonHtmlFetcher),
    /HTML/,
  );
  await assert.rejects(
    () => captureSite("https://acme.com", offlineFetcher),
    /Could not reach/,
  );
  await assert.rejects(
    () => captureSite("https://acme.com", privateRedirectFetcher),
    /public website/,
  );
});

it("constructs brand guidelines and a component library from site signals", async () => {
  const calls: string[] = [];
  const guide = await buildBrandGuideFromUrl("acme.com", fakeFetcher(calls));
  const capture = await captureSite("https://acme.com", fakeFetcher([]));
  const evidence = analyzeSite(capture);
  assert.equal(evidence.brandName, "Acme");
  assert.equal(evidence.palette.primary, "#0f766e");
  assert.equal(evidence.palette.background, "#ffffff");
  assert.equal(evidence.palette.text, "#111827");
  assert.equal(evidence.headingFont.includes("Sora"), true);
  assert.equal(evidence.bodyFont.includes("Inter"), true);
  assert.equal(evidence.radiusPx, 10);
  assert.equal(evidence.referenceImage, "https://acme.example/og.png");
  assert.equal(guide.name, "DESIGN.md");
  assert.equal(guide.sourceUrl, "https://acme.com/");
  assert.match(guide.content, /# Acme brand guidelines & component library/);
  assert.match(guide.content, /--brand-color-primary: #0f766e/);
  assert.match(guide.content, /--brand-radius-md: 10px/);
  assert.match(guide.content, /component library/i);
  assert.match(guide.content, /Studio asset generation rules/);
  assert.match(guide.content, /brand-btn/);
  assert.equal(guide.content.includes("alert(1)"), false);
  assert.equal(guide.content.includes("`for`"), false);
  assert.deepEqual(guide.warnings, []);
});

it("uses dark-mode defaults and derives palette when a site is monochrome", async () => {
  const capture = await captureSite(
    "https://mono.example",
    async () =>
      new Response(
        `<!doctype html><html><head><title>Mono</title><meta name="color-scheme" content="dark" /></head><body style="color: #e5e7eb; background: #0b0f19">Hi</body></html>`,
        { status: 200, headers: { "content-type": "text/html" } },
      ),
  );
  const evidence = analyzeSite(capture);
  assert.equal(evidence.darkMode, true);
  assert.equal(evidence.palette.background, "#0b0f19");
  assert.equal(evidence.palette.text, "#e5e7eb");
  assert.equal(evidence.palette.primary, "#2563eb");
  assert.notEqual(evidence.palette.secondary, evidence.palette.primary);
  assert.match(
    buildBrandStyleGuide(evidence),
    /--brand-color-background: #0b0f19/,
  );
});

it("normalizes colors and picks accessible foregrounds", () => {
  assert.equal(normalizeColor("#abc"), "#aabbcc");
  assert.equal(normalizeColor("rgb(15, 118, 110)"), "#0f766e");
  assert.equal(normalizeColor("rgba(15, 118, 110, 0.2)"), null);
  assert.equal(normalizeColor("hsl(180, 50%, 50%)"), "#40bfbf");
  assert.equal(normalizeColor("red"), "#ff0000");
  assert.equal(pickForeground("#ffffff"), "#111827");
  assert.equal(pickForeground("#111827"), "#ffffff");
});
