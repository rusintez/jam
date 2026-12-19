import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { zSpeechConfig } from "../src/contracts";
import { getSpeechConfig } from "../src/speech/config";

describe("speech config", () => {
  it("is disabled without a websocket endpoint", () => {
    assert.deepEqual(getSpeechConfig({}), { enabled: false, wsUrl: null });
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "   " }), {
      enabled: false,
      wsUrl: null,
    });
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "https://stt.test" }), {
      enabled: false,
      wsUrl: null,
    });
    assert.deepEqual(getSpeechConfig({ OXWHISPER_URL: "not a url" }), {
      enabled: false,
      wsUrl: null,
    });
  });

  it("exposes ws and wss endpoints", () => {
    assert.deepEqual(
      getSpeechConfig({ OXWHISPER_URL: "ws://127.0.0.1:8092" }),
      { enabled: true, wsUrl: "ws://127.0.0.1:8092/" },
    );
    const config = getSpeechConfig({
      OXWHISPER_URL: " wss://stt.example.com/v1/listen ",
    });
    assert.equal(config.enabled, true);
    assert.equal(config.wsUrl, "wss://stt.example.com/v1/listen");
    assert.equal(zSpeechConfig.safeParse(config).success, true);
  });
});
