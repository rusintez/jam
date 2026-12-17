import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { detectWeatherWidget } from "../src/shell/thread/widget-detect";

describe("weather response detection", () => {
  it("detects a weather summary in assistant markdown", () => {
    const widget = detectWeatherWidget(
      "It is sunny in San Francisco at 68°F today, with a high of 72°F.",
    );
    assert.equal(widget?.kind, "weather");
    if (widget?.kind === "weather") {
      assert.equal(widget.location, "San Francisco");
      assert.equal(widget.temperature, 68);
      assert.equal(widget.unit, "F");
      assert.equal(widget.condition, "sunny");
    }
  });

  it("detects Celsius and ignores unrelated text", () => {
    const widget = detectWeatherWidget(
      "Rain in London with 14°C and light wind.",
    );
    assert.equal(widget?.kind, "weather");
    if (widget?.kind === "weather") {
      assert.equal(widget.temperature, 14);
      assert.equal(widget.unit, "C");
      assert.equal(widget.condition, "rain");
    }
    assert.equal(detectWeatherWidget("Here is a code snippet: x = 12;"), null);
    assert.equal(detectWeatherWidget(undefined), null);
  });
});
