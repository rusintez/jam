import assert from "node:assert/strict";
import { test } from "vitest";
import {
  GOOGLE_CONNECT_LIMITATIONS,
  GOOGLE_REQUESTED_SCOPES,
  GOOGLE_SCOPE,
  GOOGLE_SCOPE_CATALOG,
  googleConnectCapabilities,
  missingGoogleScopes,
} from "../src";

test("requested scopes are all catalogued as non-sensitive", () => {
  for (const scope of GOOGLE_REQUESTED_SCOPES) {
    const entry = GOOGLE_SCOPE_CATALOG.find(item => item.scope === scope);
    assert.ok(entry, `missing catalog entry for ${scope}`);
    assert.equal(entry.tier, "non-sensitive");
  }
});

test("catalog excludes sensitive and restricted scopes", () => {
  const scopes = GOOGLE_SCOPE_CATALOG.map(entry => entry.scope);
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/gmail.readonly"),
    false,
  );
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/drive.readonly"),
    false,
  );
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/contacts.readonly"),
    false,
  );
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/calendar.events"),
    false,
  );
});

test("capabilities derive from granted scopes", () => {
  const all = googleConnectCapabilities(GOOGLE_REQUESTED_SCOPES);
  assert.deepEqual(all, {
    gmailLabels: true,
    calendarAppCreated: true,
    calendarPublicEvents: true,
    driveFile: true,
    docs: true,
    sheets: true,
    slides: true,
    meetSpaceSettings: true,
  });
  const driveOnly = googleConnectCapabilities([GOOGLE_SCOPE.driveFile]);
  assert.equal(driveOnly.docs, true);
  assert.equal(driveOnly.gmailLabels, false);
  assert.equal(driveOnly.meetSpaceSettings, false);
});

test("missing scopes and limitations describe non-sensitive limits", () => {
  const missing = missingGoogleScopes([GOOGLE_SCOPE.driveFile]);
  assert.equal(missing.includes(GOOGLE_SCOPE.driveFile), false);
  assert.equal(missing.includes(GOOGLE_SCOPE.gmailLabels), true);
  assert.ok(GOOGLE_CONNECT_LIMITATIONS.some(line => line.includes("Contacts")));
  assert.ok(GOOGLE_CONNECT_LIMITATIONS.some(line => line.includes("labels")));
});
