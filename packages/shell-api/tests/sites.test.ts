import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  isSiteHostRequest,
  normalizeSiteSlug,
  siteHost,
  siteSlugFromRequest,
  siteUrl,
  suggestedSiteSlug,
} from "../src/sites/config";
import { sanitizeSiteCookies } from "../src/sites/proxy";
import type { Env } from "../src/env";

const prod = {
  ENVIRONMENT: "production",
  SITES_DOMAIN: "breezy.zsx.app",
} as Env;
const local = { ENVIRONMENT: "development" } as Env;

describe("site config", () => {
  it("normalizes slugs and rejects reserved names", () => {
    assert.equal(normalizeSiteSlug("  My Site!  "), "my-site");
    assert.throws(() => normalizeSiteSlug("desktop"));
    assert.equal(suggestedSiteSlug("Hello World", 3000), "hello-world");
    assert.equal(suggestedSiteSlug("www", 3000), "site-3000");
  });

  it("builds production and local hosts/urls", () => {
    assert.equal(siteHost(prod, "demo"), "demo.breezy.zsx.app");
    assert.equal(siteUrl(prod, "demo"), "https://demo.breezy.zsx.app/");
    assert.equal(siteHost(local, "demo"), "demo.localhost");
    assert.equal(siteUrl(local, "demo"), "http://localhost:8788/__site/demo/");
  });

  it("extracts slugs from site host requests", () => {
    const request = new Request("https://demo.breezy.zsx.app/path", {
      headers: { host: "demo.breezy.zsx.app" },
    });
    assert.equal(siteSlugFromRequest(request, prod), "demo");
    assert.equal(isSiteHostRequest(request, prod), true);
    const reserved = new Request("https://desktop.breezy.zsx.app/", {
      headers: { host: "desktop.breezy.zsx.app" },
    });
    assert.equal(siteSlugFromRequest(reserved, prod), null);
    const localReq = new Request("http://demo.localhost:8788/", {
      headers: { host: "demo.localhost:8788" },
    });
    assert.equal(siteSlugFromRequest(localReq, local), "demo");
  });
});

describe("site proxy cookies", () => {
  it("strips Shell cookies and keeps app cookies", () => {
    assert.equal(
      sanitizeSiteCookies(
        "shell_session=secret; shell_desktop=token; app=a; theme=dark",
      ),
      "app=a; theme=dark",
    );
  });
});
