import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  createSessionToken,
  hashToken,
  parseCookies,
  SESSION_COOKIE,
  sessionCookie,
} from "../src/auth/session";

describe("session helpers", () => {
  it("parses cookies safely", () => {
    assert.deepEqual(parseCookies(null), {});
    assert.deepEqual(parseCookies("a=1; shell_session=abc%20def; bad"), {
      a: "1",
      [SESSION_COOKIE]: "abc def",
    });
  });

  it("creates and hashes session tokens", async () => {
    const one = createSessionToken();
    const two = createSessionToken();
    assert.equal(one.length, 64);
    assert.notEqual(one, two);
    const hashed = await hashToken(one);
    assert.equal(hashed.length, 64);
    assert.match(sessionCookie(one), /HttpOnly; SameSite=Lax/);
    assert.match(sessionCookie(one), new RegExp(`${SESSION_COOKIE}=`));
  });
});
