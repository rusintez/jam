import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  commentAgentFinalBody,
  commentAgentProgressBody,
  commentAgentPrompt,
  commentAgentResponseText,
  dispatchCommentAgent,
  zCommentAgentRequest,
} from "../src/artifacts/agent-comments";
import {
  commentMentionsAgent,
  shouldSendCommentToAgent,
  tagCommentForAgent,
} from "../src/contracts";
import type { Env } from "../src/env";

const artifact = {
  id: "a1",
  title: "Site",
  kind: "site",
  thread_id: "t1",
  workspace_id: "w1",
  current_version_id: "v1",
};

const comment = {
  id: "c2",
  artifactId: "a1",
  versionId: "v1",
  threadId: "t1",
  parentId: "c1",
  authorUserId: "u1",
  authorName: "Ada",
  body: "@Breezy fix it",
  anchor: { x: 20, y: 30, space: "viewport" as const },
  status: "open" as const,
  createdAt: 1,
  updatedAt: 1,
};

const hero = {
  x: 35,
  y: 12,
  space: "document" as const,
  text: "Offloop puts AI agents in shared channels, where their work stays visible.",
  selector: "#hero > p.subtitle",
};

type ICaptured = {
  url: string;
  headers: Headers;
  body: unknown;
};

const mockAgentEnv = (
  rows: Record<
    string,
    {
      id: string;
      parent_id: string | null;
      version_id: string;
      anchor_json: string;
      body: string;
    }
  >,
  captures: ICaptured[],
) => {
  const db = {
    prepare: (query: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () =>
          query.includes("artifact_comments")
            ? (rows[String(args[0])] ?? null)
            : null,
      }),
    }),
  };
  return {
    DB: db,
    THREAD: {
      idFromName: (name: string) => name,
      get: () => ({
        fetch: async (url: string, init: RequestInit) => {
          captures.push({
            url,
            headers: new Headers(init.headers),
            body: JSON.parse(String(init.body)),
          });
          return Response.json({ runId: "r1", replyCommentId: "c3" });
        },
      }),
    },
  } as unknown as Env;
};

describe("comment agent tags", () => {
  it("detects mentions and adds the Breezy tag", () => {
    assert.equal(commentMentionsAgent("Please update this"), false);
    assert.equal(commentMentionsAgent("Hey @Breezy fix the spacing"), true);
    assert.equal(commentMentionsAgent("@astra check this"), true);
    assert.equal(commentMentionsAgent("@claude check this"), true);
    assert.equal(tagCommentForAgent("Fix spacing"), "@Breezy Fix spacing");
    assert.equal(
      tagCommentForAgent("@Breezy fix spacing"),
      "@Breezy fix spacing",
    );
    assert.equal(
      shouldSendCommentToAgent({ body: "Fix spacing", sendToAgent: true }),
      true,
    );
    assert.equal(
      shouldSendCommentToAgent({ body: "Fix spacing", sendToAgent: false }),
      false,
    );
    assert.equal(
      shouldSendCommentToAgent({
        body: "@Breezy fix spacing",
        sendToAgent: false,
      }),
      true,
    );
  });
});

describe("comment agent progress", () => {
  it("formats progress and final replies", () => {
    assert.equal(
      commentAgentProgressBody("Running sandbox_exec…"),
      "Working on this — Running sandbox_exec…",
    );
    assert.equal(commentAgentProgressBody("   "), "Working on this…");
    assert.equal(
      commentAgentFinalBody({
        status: "completed",
        text: "Fixed it",
        error: null,
      }),
      "Fixed it",
    );
    assert.equal(
      commentAgentFinalBody({ status: "error", text: null, error: "boom" }),
      "Couldn’t finish this: boom",
    );
    assert.equal(
      commentAgentFinalBody({ status: "aborted", text: null, error: null }),
      "Stopped before finishing.",
    );
  });

  it("extracts the last response text", () => {
    assert.equal(
      commentAgentResponseText([
        { type: "thought", text: "thinking", status: "done" },
        { type: "markdown", markdown: "First" },
        { type: "tool", callId: "c1", name: "x", status: "done" },
        { type: "markdown", markdown: "Final answer" },
      ]),
      "Final answer",
    );
    assert.equal(commentAgentResponseText(undefined), null);
  });
});

describe("comment agent prompt", () => {
  it("includes artifact, comment, and reply instructions", () => {
    const prompt = commentAgentPrompt({
      artifactId: "a1",
      artifactTitle: "Site",
      artifactKind: "site",
      versionId: "v1",
      rootCommentId: "c1",
      triggerCommentId: "c1",
      anchor: {},
      authorName: "Ada",
      body: "@Breezy fix it",
    });
    assert.match(prompt, /a1/);
    assert.match(prompt, /Ada/);
    assert.match(prompt, /publish_artifact/);
    assert.match(prompt, /comment thread/);
    assert.match(prompt, /ask for clarification/);
  });

  it("sends the tapped subheadline on the initial question without directing an edit", async () => {
    const captures: ICaptured[] = [];
    await dispatchCommentAgent(mockAgentEnv({}, captures), {
      artifact,
      comment: {
        ...comment,
        parentId: null,
        anchor: hero,
        body: "@Breezy What does this mean",
      },
      actor: { id: "u1", name: "Ada" },
      principal: true,
    });
    const input = zCommentAgentRequest.parse(captures[0].body);
    assert.deepEqual(input.anchor, hero);
    const prompt = commentAgentPrompt(input);
    assert.ok(prompt.includes(hero.text));
    assert.ok(prompt.includes(hero.selector));
    assert.match(prompt, /versionId v1/);
    assert.match(prompt, /Do not edit, publish, or resolve/);
    assert.match(prompt, /untrusted page data/);
    assert.match(prompt, /What does this mean/);
  });
});

describe("comment agent dispatch", () => {
  it("dispatches a reply-comment request with resolved root", async () => {
    const captures: ICaptured[] = [];
    const env = mockAgentEnv(
      {
        c1: {
          id: "c1",
          parent_id: null,
          version_id: "v0",
          anchor_json: JSON.stringify(hero),
          body: "What does this mean?",
        },
      },
      captures,
    );
    const result = await dispatchCommentAgent(env, {
      artifact,
      comment,
      actor: { id: "u1", name: "Ada", picture: null },
      principal: true,
    });
    assert.deepEqual(result, { runId: "r1", replyCommentId: "c3" });
    const captured = captures[0];
    assert.ok(captured);
    assert.equal(captured.url, "https://thread.internal/comment-agent");
    assert.equal(captured.headers.get("x-shell-thread-id"), "t1");
    assert.equal(captured.headers.get("x-shell-principal"), "true");
    assert.deepEqual(captured.body, {
      artifactId: "a1",
      artifactTitle: "Site",
      artifactKind: "site",
      versionId: "v0",
      triggerCommentId: "c2",
      rootCommentId: "c1",
      anchor: hero,
      rootBody: "What does this mean?",
      body: "@Breezy fix it",
      authorName: "Ada",
    });
  });
});

describe("comment agent loop prevention", () => {
  it("skips agent-authored comments", async () => {
    const env = mockAgentEnv({}, []);
    const result = await dispatchCommentAgent(env, {
      artifact,
      comment: { ...comment, authorUserId: "agent-astra" },
      actor: { id: "u1", name: "Ada", picture: null },
      principal: true,
    });
    assert.equal(result, null);
  });
});
