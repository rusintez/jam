import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  AUDIT_CATEGORIES,
  AUDIT_KIND_LABELS,
  auditLabel,
} from "../src/shell/engine/audit";

describe("audit engine", () => {
  it("labels known kinds and prettifies unknown ones", () => {
    assert.equal(auditLabel("artifact.deleted"), "Deleted artifact");
    assert.equal(auditLabel("thread.member_added"), "Added thread member");
    assert.equal(auditLabel("approval.approved"), "Approved action");
    assert.equal(auditLabel("approval.denied"), "Denied action");
    assert.equal(auditLabel("approval.expired"), "Expired approval");
    assert.equal(auditLabel("approval.cancelled"), "Cancelled approval");
    assert.equal(
      auditLabel("workspace.approval_policy_updated"),
      "Updated approval policy",
    );
    assert.equal(auditLabel("site.rolled_back"), "Site rolled back");
    assert.equal(auditLabel("custom_event"), "Custom event");
    assert.equal(auditLabel(""), "Activity");
    assert.ok(Object.keys(AUDIT_KIND_LABELS).length >= 25);
  });

  it("exposes unique category filters with a default", () => {
    assert.equal(AUDIT_CATEGORIES[0]?.value, "");
    assert.equal(AUDIT_CATEGORIES[0]?.label, "All activity");
    const values = AUDIT_CATEGORIES.map(category => category.value);
    assert.equal(new Set(values).size, values.length);
    assert.ok(values.includes("artifact."));
    assert.ok(values.includes("invite."));
  });
});
