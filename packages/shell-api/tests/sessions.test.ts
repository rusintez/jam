import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { deviceLabelFromUserAgent } from "../src/auth/sessions";

describe("session device labels", () => {
  it("identifies common browser and platform pairs", () => {
    assert.equal(
      deviceLabelFromUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      ),
      "iPhone · Safari",
    );
    assert.equal(
      deviceLabelFromUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
      ),
      "Mac · Chrome",
    );
    assert.equal(
      deviceLabelFromUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/130.0",
      ),
      "Windows · Edge",
    );
  });

  it("falls back for missing user agents", () => {
    assert.equal(deviceLabelFromUserAgent(null), "Unknown device");
    assert.equal(
      deviceLabelFromUserAgent("curl/8.0"),
      "Unknown device · Browser",
    );
  });
});
