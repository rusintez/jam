import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { inviteAllowsUser, inviteStatusOf } from "../src/invites/policy";

const base = {
  kind: "email" as const,
  email: "ada@example.com",
  acceptedAt: null,
  expiresAt: 200,
};

describe("inviteStatusOf", () => {
  it("marks email invites accepted once, and expired after expiry", () => {
    assert.equal(inviteStatusOf(base, 100), "pending");
    assert.equal(inviteStatusOf({ ...base, acceptedAt: 150 }, 100), "accepted");
    assert.equal(
      inviteStatusOf({ ...base, acceptedAt: 150, expiresAt: 100 }, 100),
      "accepted",
    );
    assert.equal(inviteStatusOf({ ...base, expiresAt: 100 }, 100), "expired");
  });

  it("keeps open link invites pending and reusable until expiry", () => {
    const link = { ...base, kind: "link" as const, email: "" };
    assert.equal(inviteStatusOf(link, 100), "pending");
    assert.equal(inviteStatusOf({ ...link, acceptedAt: 150 }, 100), "pending");
    assert.equal(inviteStatusOf({ ...link, expiresAt: 100 }, 100), "expired");
  });
});

describe("inviteAllowsUser", () => {
  it("binds email invites case-insensitively", () => {
    assert.equal(
      inviteAllowsUser(
        { kind: "email", email: "Ada@Example.com" },
        "ada@example.com",
      ),
      true,
    );
    assert.equal(
      inviteAllowsUser(
        { kind: "email", email: "ada@example.com" },
        "bob@example.com",
      ),
      false,
    );
  });

  it("allows any signed-in user for open link invites", () => {
    assert.equal(
      inviteAllowsUser({ kind: "link", email: "" }, "bob@example.com"),
      true,
    );
  });
});
