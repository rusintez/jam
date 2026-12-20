import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { shellBreadcrumbs } from "../src/shell/engine/breadcrumbs";

describe("shell breadcrumbs", () => {
  it("builds section trails", () => {
    assert.deepEqual(
      shellBreadcrumbs({ workspaceName: "Acme", nav: "inbox" }),
      [
        { id: "workspace", label: "Acme", current: false },
        { id: "inbox", label: "Inbox", current: true },
      ],
    );
    for (const nav of ["drive", "settings", "library"] as const) {
      const expected = nav[0].toUpperCase() + nav.slice(1);
      assert.deepEqual(
        shellBreadcrumbs({ workspaceName: "Acme", nav }).map(c => c.label),
        ["Acme", expected],
      );
    }
  });

  it("builds CoS trail with fallback workspace", () => {
    assert.deepEqual(shellBreadcrumbs({ workspaceName: "", nav: "cos" }), [
      { id: "workspace", label: "Shell", current: false },
      { id: "cos", label: "CoS", current: true },
    ]);
  });
});

describe("thread settings breadcrumbs", () => {
  it("builds thread settings trails", () => {
    assert.deepEqual(
      shellBreadcrumbs({
        workspaceName: "Acme",
        nav: "thread-settings",
        projectName: "Launch",
        threadTitle: "Hero copy",
      }),
      [
        { id: "workspace", label: "Acme", current: false },
        { id: "project", label: "Launch", current: false },
        { id: "thread", label: "Hero copy", current: false },
        { id: "thread-settings", label: "Settings", current: true },
      ],
    );
  });

  it("builds thread trails with optional project and title fallback", () => {
    assert.deepEqual(
      shellBreadcrumbs({
        workspaceName: "Acme",
        nav: "thread",
        projectName: "Launch",
        threadTitle: "Hero copy",
      }),
      [
        { id: "workspace", label: "Acme", current: false },
        { id: "project", label: "Launch", current: false },
        { id: "thread", label: "Hero copy", current: true },
      ],
    );
    assert.deepEqual(
      shellBreadcrumbs({
        workspaceName: "Acme",
        nav: "thread",
        projectName: " ",
        threadTitle: null,
      }).map(crumb => crumb.label),
      ["Acme", "Thread"],
    );
  });
});
