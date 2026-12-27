// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, it, vi } from "vitest";
import {
  zThreadEvent,
  type IArtifactDetail,
  type IThreadEvent,
  type IThreadSummary,
  type IThreadMessage,
} from "@uikit/shell-api/contracts";
import { ShellApp, type IShellAppProps } from "../src/shell/ui/ShellApp";
import type { IShellTransport } from "../src/shell/transport/types";
import {
  publicationThread,
  studioSearch,
  studioTargetFromUrl,
} from "../src/shell/engine/studio-preview";

const workspace = {
  id: "w",
  accountId: "a",
  name: "Workspace",
  slug: "workspace",
  role: "principal" as const,
};
const thread: IThreadSummary = {
  id: "t",
  workspaceId: "w",
  projectId: null,
  kind: "thread",
  title: "Demo",
  readOnly: false,
  createdBy: "me",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
};
const version = (id: string) => ({
  id,
  entryPath: "index.html",
  fileCount: 1,
  sizeBytes: 123,
  createdAt: 1,
  createdBy: "me",
  previewUrl: `https://preview.breezy.zsx.app/p/art-deck/${id}/index.html`,
});
const latest = version("ver-latest");
const old = version("ver-old");
const detail: IArtifactDetail = {
  artifact: {
    id: "art-deck",
    workspaceId: "w",
    projectId: null,
    projectName: null,
    title: "Deck",
    kind: "site",
    threadId: "t",
    threadTitle: "Demo",
    currentVersionId: latest.id,
    previewUrl: latest.previewUrl,
    createdBy: "me",
    creatorName: "Ada",
    createdAt: 1,
    updatedAt: 2,
    versionCount: 2,
    commentCount: 0,
    openCommentCount: 0,
  },
  versions: [latest, old],
  comments: [],
};
const publication = (seq: number, studioUserId = "me"): IThreadMessage => ({
  id: `m-${seq}`,
  threadId: "t",
  seq,
  authorKind: "agent",
  authorId: "agent-astra",
  authorName: "Astra",
  createdAt: seq,
  parts: [
    {
      type: "artifact",
      id: "art-deck",
      kind: "site",
      title: "Deck",
      url: old.previewUrl,
      studioUserId,
    },
  ],
});
const historyMessage: IThreadMessage = {
  ...publication(1),
  parts: [
    {
      type: "markdown",
      markdown: `- **Live preview:** ${old.previewUrl}.\n- [See deck](${old.previewUrl})\n- [Other](https://example.org/)\n- \`${old.previewUrl}\``,
    },
    { type: "text", text: old.previewUrl },
    {
      type: "file",
      id: "file-md",
      name: "notes.md",
      mime: "text/markdown; charset=utf-8",
      size: 12,
    },
    { type: "artifact", id: "art-deck", kind: "file", title: "Plan.md" },
  ],
};
let receive: (event: IThreadEvent) => void;
const openFileArtifact = vi.fn(async () => ({
  artifactId: "art-deck",
  versionId: old.id,
  title: "notes.md",
}));
const transport: IShellTransport = {
  getAuthProviders: vi.fn(),
  signOut: vi.fn(),
  getInvitePreview: vi.fn(),
  acceptInvite: vi.fn(),
  sendMessage: vi.fn(),
  getMe: async () => ({
    user: { id: "me", email: "ada@example.test", name: "Ada" },
    account: { id: "a", name: "A", plan: "team" },
    workspaces: [workspace],
    isPrincipal: true,
    capabilities: {
      principal: true,
      cos: true,
      library: true,
      manageWorkspace: true,
      createThread: true,
      inviteToThread: true,
      linkResources: true,
    },
  }),
  listWorkspace: async () => ({
    workspace,
    role: "principal",
    projects: [],
    threads: [thread],
    inbox: [],
    sandboxes: [],
  }),
  getThreadSnapshot: async () => ({
    thread,
    seq: 2,
    messages: [historyMessage, publication(2)],
    runs: [],
    resourceLinks: [],
    presence: [],
  }),
  subscribeWorkspace: () => vi.fn(),
  subscribeThread: (_id, _after, onEvent) => {
    receive = onEvent;
    return vi.fn();
  },
  listThreadArtifacts: async () => ({ artifacts: [detail.artifact] }),
  getArtifact: async () => detail,
  openFileArtifact,
};
let root: Root;
beforeEach(async () => {
  openFileArtifact.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Element.prototype.getAnimations = () => [];
  HTMLElement.prototype.scrollIntoView = vi.fn();
  history.replaceState(null, "", "/a/w/threads/t?keep=1");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(createElement<IShellAppProps>(ShellApp, { transport })),
  );
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const frame = () =>
  document.querySelector<HTMLIFrameElement>(".shell-studio-frame")?.src;
const frameElement = () => {
  const element = document.querySelector<HTMLIFrameElement>(
    ".shell-studio-frame",
  );
  assert.ok(element);
  return element;
};
const spyFramePostMessage = () => {
  const element = frameElement();
  const post = vi.fn((_message: unknown) => undefined);
  if (element.contentWindow) {
    Object.defineProperty(element.contentWindow, "postMessage", {
      value: post,
      configurable: true,
    });
  }
  return { element, post };
};
const publish = (seq: number, user = "me") =>
  act(async () =>
    receive(
      zThreadEvent.parse({
        type: "message.created",
        seq,
        message: publication(seq, user),
      }),
    ),
  );
const click = async (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  assert.ok(element, selector);
  await act(async () => element.click());
};
it("opens a fresh publication for the requester once, ignoring history and teammates", async () => {
  assert.equal(frame(), undefined);
  await publish(3, "other");
  assert.equal(frame(), undefined);
  await publish(4);
  assert.equal(frame(), latest.previewUrl);
  assert.equal(document.querySelector(".shell-studio-tabs"), null);
  assert.ok(document.querySelector('[aria-label="Select board or artifact"]'));
  await click(".shell-studio-close");
  await publish(4);
  assert.equal(frame(), undefined);
  assert.equal(location.search, "?keep=1");
});
it("opens the linked version from old messages and respects ordinary links and code", async () => {
  assert.equal(document.querySelectorAll(".shell-markdown a").length, 3);
  assert.equal(
    document
      .querySelector('a[href="https://example.org/"]')
      ?.getAttribute("target"),
    "_blank",
  );
  for (const selector of [
    ".shell-markdown a",
    ".shell-markdown .shell-md-bullet:nth-child(2) a",
    ".shell-message-text a",
    'a.shell-artifact-card[aria-label="Open Deck in Studio"]',
  ]) {
    await click(selector);
    assert.equal(frame(), old.previewUrl);
    await click(".shell-studio-close");
    assert.equal(location.search, "?keep=1");
  }
  await click('a.shell-artifact-card[aria-label="Open Deck in Studio"]');
  const { element, post } = spyFramePostMessage();
  await publish(3);
  assert.equal(frameElement(), element);
  assert.equal(frame(), old.previewUrl);
  assert.ok(
    post.mock.calls.some(([message]) => {
      const data = message as { type?: string; url?: string };
      return (
        data?.type === "shell-preview:reload" && data.url === latest.previewUrl
      );
    }),
  );
});
it("opens artifact cards without urls and markdown file cards in Studio", async () => {
  await click('a.shell-artifact-card[aria-label="Open Plan.md in Studio"]');
  assert.equal(frame(), latest.previewUrl);
  await click(".shell-studio-close");
  assert.equal(location.search, "?keep=1");
  const fileButton = document.querySelector<HTMLElement>(".shell-file-main");
  assert.ok(fileButton);
  await act(async () => {
    fileButton.click();
    await openFileArtifact.mock.results[0]?.value;
  });
  assert.deepEqual(openFileArtifact.mock.calls[0], ["file-md"]);
  assert.equal(frame(), old.previewUrl);
});
it("does not substitute a different version for a missing preview", async () => {
  history.pushState(
    null,
    "",
    "/a/w/threads/t?artifact=art-deck&studioVersion=ver-missing",
  );
  await act(async () => {
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  assert.equal(frame(), undefined);
  await click(".shell-studio-empty button");
  assert.equal(frame(), latest.previewUrl);
});
it("rejects lookalike and malformed preview links and scopes publication to the current workspace", () => {
  assert.equal(
    studioTargetFromUrl(
      "https://preview.breezy.zsx.app.example.org/p/art-a/ver-b/index.html",
    ),
    null,
  );
  assert.equal(
    studioTargetFromUrl("https://preview.breezy.zsx.app/p/bad"),
    null,
  );
  assert.equal(publicationThread("/a/w/cos", "w", "c"), "c");
  assert.equal(publicationThread("/a/other/threads/t", "w"), null);
  assert.equal(
    studioSearch("?studio=1&comment=c-1", {
      artifactId: "art-2",
      versionId: "ver-3",
    }),
    "?artifact=art-2&studioVersion=ver-3",
  );
  assert.equal(
    studioSearch("?artifact=art-1", {
      artifactId: "art-1",
      commentId: "c-2",
    }),
    "?artifact=art-1&comment=c-2",
  );
});
