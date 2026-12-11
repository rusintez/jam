import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { safeRemoteUrl } from "../src/remote-url";

const base = "https://jam.zsx.app";

describe("remote image URL policy", () => {
  it("accepts https public hosts", () => {
    assert.ok(safeRemoteUrl("https://example.com/a.png", base));
    assert.ok(safeRemoteUrl("/api/assets/doc/a", base));
  });

  it("rejects private and loopback hosts", () => {
    assert.equal(safeRemoteUrl("http://127.0.0.1/a.png", base), null);
    assert.equal(safeRemoteUrl("http://localhost/a.png", base), null);
    assert.equal(safeRemoteUrl("http://10.1.2.3/a.png", base), null);
    assert.equal(safeRemoteUrl("http://[::1]/a.png", base), null);
    assert.equal(safeRemoteUrl("http://[fd00::1]/a.png", base), null);
    assert.equal(safeRemoteUrl("http://0.0.0.0/a.png", base), null);
    assert.equal(safeRemoteUrl("http://[::ffff:127.0.0.1]/a.png", base), null);
    assert.equal(safeRemoteUrl("http://100.64.0.1/a.png", base), null);
    assert.equal(safeRemoteUrl("http://printer.local/a.png", base), null);
    assert.equal(safeRemoteUrl("http://db.internal/a.png", base), null);
  });

  it("rejects other protocols and malformed URLs", () => {
    assert.equal(safeRemoteUrl("file:///etc/passwd", base), null);
    assert.equal(safeRemoteUrl("http://[", base), null);
  });
});
