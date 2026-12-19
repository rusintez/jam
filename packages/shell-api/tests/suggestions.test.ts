import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadMessage, IThreadPlan } from "../src/contracts";
import {
  buildSuggestionPrompt,
  parseSuggestionCache,
  parseSuggestionResponse,
} from "../src/thread/suggestions";

const message = (
  id: string,
  authorKind: IThreadMessage["authorKind"],
  text: string,
): IThreadMessage => ({
  id,
  threadId: "t1",
  seq: 1,
  authorKind,
  authorId: authorKind === "agent" ? "agent-breezy" : "u1",
  authorName: authorKind === "agent" ? "Breezy" : "Ada",
  parts: [{ type: "markdown", markdown: text }],
  createdAt: 1,
});

describe("thread suggestion prompts", () => {
  it("includes recent conversation, plan and project context", () => {
    const plan: IThreadPlan = {
      id: "p1",
      threadId: "t1",
      status: "active",
      explanation: "Ship the launch page",
      steps: [
        { id: "s1", title: "Draft copy", status: "completed" },
        { id: "s2", title: "Build page", status: "in_progress" },
      ],
      createdAt: 1,
      updatedAt: 2,
    };
    const prompt = buildSuggestionPrompt({
      thread: { title: "Launch", kind: "thread" },
      workspaceName: "Acme",
      projectName: "Website",
      plan,
      messages: [
        message("m1", "user", "Build the landing page"),
        message("m2", "agent", "I started the hero section."),
        message("m3", "system", "Run completed"),
      ],
    });
    assert.match(prompt, /Thread: Launch/);
    assert.match(prompt, /Workspace: Acme/);
    assert.match(prompt, /Project: Website/);
    assert.match(prompt, /Status: active/);
    assert.match(prompt, /Build page \[in_progress\]/);
    assert.match(prompt, /USER: Build the landing page/);
    assert.match(prompt, /BREEZY: I started the hero section\./);
    assert.doesNotMatch(prompt, /Run completed/);
  });
});

describe("thread suggestion response parsing", () => {
  it("parses arrays, fenced JSON and suggestions objects", () => {
    assert.deepEqual(
      parseSuggestionResponse(
        '["Refine the hero copy", "Refine the hero copy", "Add pricing"]',
      ),
      ["Refine the hero copy", "Add pricing"],
    );
    assert.deepEqual(
      parseSuggestionResponse(
        '```json\n["Build the page", "Test mobile"]\n```',
      ),
      ["Build the page", "Test mobile"],
    );
    assert.deepEqual(
      parseSuggestionResponse(
        '{"suggestions":["1. Draft the copy","- Build the page"]}',
      ),
      ["Draft the copy", "Build the page"],
    );
  });

  it("drops overly long suggestions", () => {
    assert.deepEqual(
      parseSuggestionResponse(
        '["Rewrite the entire hero headline for launch"]',
      ),
      [],
    );
  });
});

describe("thread suggestion fallback and cache", () => {
  it("falls back to cleaned lines and rejects filler headers", () => {
    assert.deepEqual(
      parseSuggestionResponse(
        "Here are three suggestions:\n1. Update the hero\n2. Add pricing\n3. Test mobile",
      ),
      ["Update the hero", "Add pricing", "Test mobile"],
    );
  });

  it("parses cached suggestions and rejects bad cache values", () => {
    assert.deepEqual(
      parseSuggestionCache(
        '{"fingerprint":"f1","suggestions":["Update hero","Add pricing"]}',
      ),
      { fingerprint: "f1", suggestions: ["Update hero", "Add pricing"] },
    );
    assert.equal(parseSuggestionCache(null), null);
    assert.equal(parseSuggestionCache("bad json"), null);
    assert.equal(
      parseSuggestionCache('{"fingerprint":"f1","suggestions":[]}'),
      null,
    );
  });
});
