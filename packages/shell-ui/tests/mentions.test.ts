import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  ICollaborator,
  ISite,
  ISkill,
  IThreadResourceLink,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  buildMentionDirectory,
  filterMentionGroups,
  findMentionTarget,
  flattenMentionGroups,
  isMentionableKind,
  mentionDestination,
  mentionKey,
  mentionKindLabel,
  mentionPartOf,
  mentionScore,
  type IMentionTarget,
} from "../src/shell/engine/mentions";

const siteTarget: IMentionTarget = {
  kind: "site",
  id: "site-1",
  label: "Q1 launch site",
  url: "https://q1.breezy.zsx.app",
};
const designTarget: IMentionTarget = {
  kind: "design",
  id: "design-1",
  label: "Pricing page v3",
};
const boardTarget: IMentionTarget = {
  kind: "jam_board",
  id: "board-1",
  label: "Launch checklist",
};
const personTarget: IMentionTarget = {
  kind: "user",
  id: "u-mila",
  label: "Mila Popova",
};

const home = {
  workspace: { id: "ws-1", accountId: "acc-1", name: "Acme" },
  resources: [
    {
      id: "design-1",
      workspaceId: "ws-1",
      kind: "design",
      name: "Pricing page v3",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "board-1",
      workspaceId: "ws-1",
      kind: "jam_board",
      name: "Launch checklist",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "conn-1",
      workspaceId: "ws-1",
      kind: "connector",
      name: "Linear",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "skill-row",
      workspaceId: "ws-1",
      kind: "skill",
      name: "Duplicate skill row",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "secret-1",
      workspaceId: "ws-1",
      kind: "secret",
      name: "Stripe key",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "vault-1",
      workspaceId: "ws-1",
      kind: "vault",
      name: "Team vault",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "site-row",
      workspaceId: "ws-1",
      kind: "site",
      name: "Stale site row",
      ownerUserId: "u1",
      createdAt: 1,
    },
    {
      id: "comp-1",
      workspaceId: "ws-1",
      kind: "computer",
      name: "Build box",
      ownerUserId: "u1",
      createdAt: 1,
    },
  ],
  sandboxes: [
    { id: "sb-1", name: "breezy-dev", isDefault: true, status: "running" },
  ],
} as unknown as IWorkspaceHome;

const collaborators: ICollaborator[] = [
  { userId: "u-me", name: "Vladimir Popov" },
  { userId: "u-mila", name: "Mila Popova" },
];

const sites = [
  { id: "site-1", title: "Q1 launch site", url: "https://q1.breezy.zsx.app" },
] as unknown as ISite[];

const skills = [
  { id: "skill-1", name: "Launch copy review", builtIn: false },
  { id: "skill-builtin", name: "Studio library", builtIn: true },
] as unknown as ISkill[];

const links = [
  { kind: "design", resourceId: "design-1", name: "Pricing page v3" },
  { kind: "secret", resourceId: "secret-1", name: "Stripe key" },
  { kind: "design", resourceId: "design-1", name: "Pricing page v3" },
] as unknown as IThreadResourceLink[];

const directory = buildMentionDirectory({
  home,
  meId: "u-me",
  collaborators,
  sites,
  skills,
  resourceLinks: links,
});

const smallDirectory = {
  people: [personTarget],
  resources: [siteTarget, designTarget, boardTarget],
  linked: [designTarget],
};

describe("mention directory", () => {
  it("lists collaborators except yourself", () => {
    assert.deepEqual(directory.people, [personTarget]);
  });

  it("builds resources from sites, library resources, skills and sandboxes", () => {
    const keys = directory.resources.map(target =>
      mentionKey(target.kind, target.id),
    );
    assert.deepEqual(keys.toSorted(), [
      "computer:comp-1",
      "connector:conn-1",
      "design:design-1",
      "jam_board:board-1",
      "sandbox:sb-1",
      "site:site-1",
      "skill:skill-1",
    ]);
    assert.equal(
      directory.resources.find(t => t.id === "site-1")?.url,
      "https://q1.breezy.zsx.app",
    );
  });

  it("keeps linked resources mentionable-only and deduplicated", () => {
    assert.deepEqual(directory.linked, [
      { kind: "design", id: "design-1", label: "Pricing page v3" },
    ]);
  });

  it("resolves targets across people, resources and links", () => {
    assert.deepEqual(
      findMentionTarget(directory, "user", "u-mila"),
      personTarget,
    );
    assert.deepEqual(
      findMentionTarget(directory, "jam_board", "board-1"),
      boardTarget,
    );
    assert.equal(findMentionTarget(directory, "design", "missing"), null);
  });
});

const filteredIds = (query: string) =>
  flattenMentionGroups(
    filterMentionGroups({ query, directory: smallDirectory }),
  ).map(target => target.id);

const filteredGroups = (query: string) =>
  filterMentionGroups({ query, directory: smallDirectory }).map(
    group => group.label,
  );

describe("mention picker groups", () => {
  it("puts people and thread resources first, then library groups", () => {
    const groups = filterMentionGroups({
      query: "",
      directory: smallDirectory,
    });
    assert.deepEqual(
      groups.map(group => group.label),
      ["People in this thread", "In this thread", "Sites", "Boards"],
    );
    assert.deepEqual(
      flattenMentionGroups(groups).map(t => t.id),
      ["u-mila", "design-1", "site-1", "board-1"],
    );
  });

  it("filters by name prefix, substring and kind label", () => {
    assert.deepEqual(filteredIds("q1"), ["site-1"]);
    assert.deepEqual(filteredIds("launch"), ["site-1", "board-1"]);
    assert.deepEqual(filteredIds("board"), ["board-1"]);
    assert.deepEqual(filteredGroups("mil"), ["People in this thread"]);
    assert.deepEqual(filteredIds("zzz"), []);
  });

  it("scores prefix matches before substrings", () => {
    const target = { kind: "file" as const, id: "f1", label: "Launch brief" };
    assert.equal(mentionScore(target, ""), 0);
    assert.equal(mentionScore(target, "la"), 0);
    assert.ok((mentionScore(target, "brief") ?? 99) > 1);
    assert.equal(mentionScore(target, "file"), 2);
    assert.equal(mentionScore(target, "zzz"), null);
  });
});

const destinationHref = (target: IMentionTarget) =>
  mentionDestination("acc-1", target)?.href ?? "";

describe("mention destinations", () => {
  it("opens sites externally and library resources in the app", () => {
    assert.deepEqual(mentionDestination("acc-1", siteTarget), {
      href: "https://q1.breezy.zsx.app",
      external: true,
    });
    assert.equal(mentionDestination("acc-1", { kind: "site", id: "s" }), null);
    assert.equal(mentionDestination("acc-1", personTarget), null);
  });

  it("builds library deep links per kind", () => {
    assert.equal(
      destinationHref(boardTarget),
      "/a/acc-1/library?category=boards&board=board-1",
    );
    assert.equal(
      destinationHref(designTarget),
      "/a/acc-1/library?category=designs&resource=design-1",
    );
    assert.equal(
      destinationHref({ kind: "skill", id: "skill-1", label: "Skill" }),
      "/a/acc-1/library?category=skills&skill=skill-1",
    );
    assert.equal(
      destinationHref({ kind: "sandbox", id: "sb-1", label: "Workspace" }),
      "/a/acc-1/library?workspace=sb-1",
    );
    assert.equal(
      destinationHref({ kind: "other", id: "o-1", label: "Other" }),
      "/a/acc-1/library?category=other&resource=o-1",
    );
    assert.equal(
      destinationHref({ kind: "computer", id: "c-1", label: "Box" }),
      "/a/acc-1/library?category=other&resource=c-1",
    );
  });
});

describe("mention helpers", () => {
  it("maps mention part payloads and labels", () => {
    assert.deepEqual(mentionPartOf(personTarget), {
      type: "mention",
      kind: "user",
      id: "u-mila",
      label: "Mila Popova",
    });
    assert.equal(
      mentionPartOf({ ...personTarget, label: "x".repeat(200) }).label.length,
      160,
    );
    assert.equal(isMentionableKind("secret"), false);
    assert.equal(isMentionableKind("site"), true);
    assert.equal(mentionKindLabel("jam_board"), "Board");
    assert.equal(mentionKindLabel("unknown"), "Resource");
  });
});
