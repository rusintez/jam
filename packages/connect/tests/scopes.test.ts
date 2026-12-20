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

test("requested scopes are catalogued with expected tiers", () => {
  const sensitive = new Set<string>([GOOGLE_SCOPE.gmailSend]);
  for (const scope of GOOGLE_REQUESTED_SCOPES) {
    const entry = GOOGLE_SCOPE_CATALOG.find(item => item.scope === scope);
    assert.ok(entry, `missing catalog entry for ${scope}`);
    assert.equal(
      entry.tier,
      sensitive.has(scope) ? "sensitive" : "non-sensitive",
    );
  }
});

test("catalog excludes restricted and out-of-scope scopes", () => {
  const scopes = GOOGLE_SCOPE_CATALOG.map(entry => entry.scope);
  assert.equal(scopes.includes(GOOGLE_SCOPE.gmailSend), true);
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/gmail.readonly"),
    false,
  );
  assert.equal(
    scopes.includes("https://www.googleapis.com/auth/gmail.compose"),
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
    gmailSend: true,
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
  assert.equal(driveOnly.gmailSend, false);
  assert.equal(driveOnly.meetSpaceSettings, false);
});

test("missing scopes and limitations describe connector limits", () => {
  const missing = missingGoogleScopes([GOOGLE_SCOPE.driveFile]);
  assert.equal(missing.includes(GOOGLE_SCOPE.driveFile), false);
  assert.equal(missing.includes(GOOGLE_SCOPE.gmailLabels), true);
  assert.equal(missing.includes(GOOGLE_SCOPE.gmailSend), true);
  assert.ok(GOOGLE_CONNECT_LIMITATIONS.some(line => line.includes("Contacts")));
  assert.ok(GOOGLE_CONNECT_LIMITATIONS.some(line => line.includes("labels")));
  assert.ok(GOOGLE_CONNECT_LIMITATIONS.some(line => line.includes("send")));
});
