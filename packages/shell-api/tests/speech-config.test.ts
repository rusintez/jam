import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { zSpeechConfig } from "../src/contracts";
import { getSpeechConfig } from "../src/speech/config";

describe("speech config", () => {
  it("is disabled without Cloudflare AI or a websocket endpoint", () => {
    assert.deepEqual(getSpeechConfig({}), {
      enabled: false,
      provider: null,
      wsUrl: null,
    });
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "   " }), {
      enabled: false,
      provider: null,
      wsUrl: null,
    });
  });

  it("ignores non-websocket URLs", () => {
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "https://stt.test" }), {
      enabled: false,
      provider: null,
      wsUrl: null,
    });
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "not a url" }), {
      enabled: false,
      provider: null,
      wsUrl: null,
    });
  });
});

describe("speech providers", () => {
  it("prefers Cloudflare AI when the binding is available", () => {
    assert.deepEqual(getSpeechConfig({ AI: {} }), {
      enabled: true,
      provider: "cloudflare",
      wsUrl: null,
    });
    assert.deepEqual(
      getSpeechConfig({ AI: {}, OXWHISPER_URL: "wss://stt.example.com" }),
      {
        enabled: true,
        provider: "cloudflare",
        wsUrl: "wss://stt.example.com/",
      },
    );
  });

  it("exposes ws and wss endpoints as the streaming fallback", () => {
    assert.deepEqual(
      getSpeechConfig({ OXWHISPER_URL: "ws://127.0.0.1:8092" }),
      { enabled: true, provider: "oxwhisper", wsUrl: "ws://127.0.0.1:8092/" },
    );
    const config = getSpeechConfig({
      OXWHISPER_URL: " wss://stt.example.com/v1/listen ",
    });
    assert.equal(config.enabled, true);
    assert.equal(config.provider, "oxwhisper");
    assert.equal(config.wsUrl, "wss://stt.example.com/v1/listen");
    assert.equal(zSpeechConfig.safeParse(config).success, true);
  });
});
