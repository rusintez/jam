import assert from "node:assert/strict";
import { test } from "vitest";
import {
  MICROSOFT_CONNECT_LIMITATIONS,
  MICROSOFT_REQUESTED_SCOPES,
  MICROSOFT_SCOPE,
  MICROSOFT_SCOPE_CATALOG,
  microsoftConnectCapabilities,
  missingMicrosoftScopes,
} from "../src";

test("Microsoft requested scopes are catalogued", () => {
  for (const scope of MICROSOFT_REQUESTED_SCOPES) {
    const entry = MICROSOFT_SCOPE_CATALOG.find(item => item.scope === scope);
    assert.ok(entry, `missing catalog entry for ${scope}`);
  }
});

test("Microsoft capabilities derive from granted scopes", () => {
  const all = microsoftConnectCapabilities(MICROSOFT_REQUESTED_SCOPES);
  assert.deepEqual(all, {
    mailRead: true,
    mailSend: true,
    mailDrafts: true,
    calendar: true,
    drive: true,
    docs: true,
  });
  const mailOnly = microsoftConnectCapabilities([
    MICROSOFT_SCOPE.mailReadWrite,
  ]);
  assert.equal(mailOnly.mailRead, true);
  assert.equal(mailOnly.mailDrafts, true);
  assert.equal(mailOnly.mailSend, false);
  assert.equal(mailOnly.calendar, false);
  assert.equal(mailOnly.drive, false);
});

test("Microsoft missing scopes and limitations describe connector limits", () => {
  const missing = missingMicrosoftScopes([MICROSOFT_SCOPE.filesReadWrite]);
  assert.equal(missing.includes(MICROSOFT_SCOPE.filesReadWrite), false);
  assert.equal(missing.includes(MICROSOFT_SCOPE.mailReadWrite), true);
  assert.equal(missing.includes(MICROSOFT_SCOPE.calendarsReadWrite), true);
  assert.ok(
    MICROSOFT_CONNECT_LIMITATIONS.some(line => line.includes("mailbox")),
  );
  assert.ok(
    MICROSOFT_CONNECT_LIMITATIONS.some(line => line.includes("OneDrive")),
  );
});
