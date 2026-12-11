import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createSingleFlight } from "../src/board/single-flight";

describe("single flight", () => {
  it("ignores a second run while the first is pending", async () => {
    const flight = createSingleFlight();
    let release: (() => void) | undefined;
    const first = flight.run(
      () => new Promise<number>(resolve => (release = () => resolve(1))),
    );
    const second = flight.run(async () => 2);
    assert.equal(await second, undefined);
    release?.();
    assert.equal(await first, 1);
  });

  it("allows a new run after completion and after failure", async () => {
    const flight = createSingleFlight();
    assert.equal(await flight.run(async () => 1), 1);
    await assert.rejects(
      flight.run(async () => Promise.reject(new Error("x"))),
    );
    assert.equal(flight.busy, false);
    assert.equal(await flight.run(async () => 2), 2);
  });
});
