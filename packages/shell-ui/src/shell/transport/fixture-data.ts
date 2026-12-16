import type {
  IInboxRow,
  IMeResponse,
  IThreadMessage,
  IThreadResourceLink,
  IThreadRun,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  cosMessages,
  launchMessages,
  personalMessages,
  privateMessages,
  researchMessages,
  whatsappMessages,
} from "./fixture-messages";
import {
  northwindBriefMessages,
  northwindBriefSummary,
  northwindMessages,
  northwindSummary,
  projectNorthwind,
  workspaceNorthwind,
} from "./fixture-guest";
import {
  cosSummary,
  launchLinks,
  launchRun,
  launchSummary,
  personalSummary,
  privateSummary,
  projects,
  researchSummary,
  whatsappSummary,
  workspaceGeneral,
  workspacePersonal,
} from "./fixture-seed";

export type IFixtureMode = "principal" | "member";

export type IFixtureThreadData = {
  summary: IThreadSummary;
  messages: IThreadMessage[];
  runs: IThreadRun[];
  links: IThreadResourceLink[];
};

export type IFixtureData = {
  mode: IFixtureMode;
  me: IMeResponse;
  workspaces: Record<string, IWorkspaceHome>;
  threads: Record<string, IFixtureThreadData>;
  memberThreadIds: Record<IFixtureMode, string[]>;
};

const inboxRow = (thread: IThreadSummary): IInboxRow => ({
  threadId: thread.id,
  workspaceId: thread.workspaceId,
  threadTitle: thread.title,
  readOnly: thread.readOnly,
  lastMessageAt: thread.lastMessageAt ?? thread.createdAt,
  lastSummary: thread.lastSummary ?? "",
  lastAuthorName: thread.lastAuthorName ?? "Unknown",
});

const generalThreads = [
  launchSummary,
  researchSummary,
  whatsappSummary,
  privateSummary,
];

const memberThreadIds = ["t-launch", "t-whatsapp"];

const withThreads = (threads: readonly IThreadSummary[]) =>
  threads.map(thread => ({ ...thread }));

const withInbox = (threads: readonly IThreadSummary[]) =>
  threads
    .map(thread => inboxRow(thread))
    .toSorted((a, b) => b.lastMessageAt - a.lastMessageAt);

const generalResources = [
  {
    id: "res-jam-launch",
    workspaceId: "ws-general",
    kind: "jam_board" as const,
    name: "Launch jam board",
    ownerUserId: "u-principal",
    createdAt: 1_765_000_000_000,
  },
  {
    id: "res-gmail",
    workspaceId: "ws-general",
    kind: "connector" as const,
    name: "Gmail · founder@acme.test",
    ownerUserId: "u-principal",
    createdAt: 1_765_000_001_000,
  },
];

const northwindResources = [
  {
    id: "res-northwind-brief",
    workspaceId: "ws-northwind",
    kind: "file" as const,
    name: "Rebrand brief.pdf",
    ownerUserId: "u-maya",
    createdAt: 1_765_000_002_000,
  },
];

const generalSandboxes = [
  {
    id: "sb-general",
    name: "Workspace sandbox",
    isDefault: true,
    status: "ready",
  },
  {
    id: "sb-research",
    name: "Research sandbox",
    isDefault: false,
    status: "idle",
  },
];

const sandboxForWorkspace = (workspaceId: string) =>
  workspaceId === "ws-general"
    ? {
        id: "sb-general",
        name: "Workspace sandbox",
        isDefault: true,
        status: "ready",
      }
    : workspaceId === "ws-northwind"
      ? {
          id: "sb-northwind",
          name: "Workspace sandbox",
          isDefault: true,
          status: "ready",
        }
      : {
          id: "sb-personal",
          name: "Workspace sandbox",
          isDefault: true,
          status: "ready",
        };

const memberWorkspace = (): IWorkspaceHome => {
  const threads = generalThreads.filter(thread =>
    memberThreadIds.includes(thread.id),
  );
  return {
    workspace: workspaceGeneral,
    role: "member",
    cosThreadId: null,
    projects: projects.map(project => ({ ...project })),
    threads: withThreads(threads),
    inbox: withInbox(threads),
    sandboxes: structuredClone(generalSandboxes),
    resources: structuredClone(generalResources),
  };
};

const principalGeneral = (): IWorkspaceHome => ({
  workspace: workspaceGeneral,
  role: "principal",
  cosThreadId: "t-cos",
  projects: projects.map(project => ({ ...project })),
  threads: withThreads(generalThreads),
  inbox: withInbox(generalThreads),
  sandboxes: structuredClone(generalSandboxes),
  resources: structuredClone(generalResources),
});

const principalPersonal = (): IWorkspaceHome => ({
  workspace: workspacePersonal,
  role: "principal",
  projects: [],
  threads: [{ ...personalSummary }],
  inbox: [inboxRow(personalSummary)],
  sandboxes: [
    {
      id: "sb-personal",
      name: "Workspace sandbox",
      isDefault: true,
      status: "ready",
    },
  ],
});

const northwindThreads = [northwindSummary, northwindBriefSummary];

const northwindWorkspace = (): IWorkspaceHome => ({
  workspace: workspaceNorthwind,
  role: "member",
  cosThreadId: null,
  projects: [{ ...projectNorthwind }],
  threads: withThreads(northwindThreads),
  inbox: withInbox(northwindThreads),
  sandboxes: [
    {
      id: "sb-northwind",
      name: "Workspace sandbox",
      isDefault: true,
      status: "ready",
    },
  ],
  resources: structuredClone(northwindResources),
});

const fixtureUser = (isPrincipal: boolean): IMeResponse["user"] =>
  isPrincipal
    ? {
        id: "u-principal",
        email: "avery@acme.test",
        name: "Avery Quinn",
        picture: null,
      }
    : {
        id: "u-member",
        email: "jordan@acme.test",
        name: "Jordan Lee",
        picture: null,
      };

const fixtureWorkspaces = (isPrincipal: boolean): IMeResponse["workspaces"] =>
  isPrincipal
    ? [
        {
          id: "ws-general",
          accountId: "acc-acme",
          name: "Acme Inc",
          slug: "general",
          role: "principal",
        },
        {
          id: "ws-personal",
          accountId: "acc-acme",
          name: "Personal",
          slug: "personal",
          role: "principal",
        },
        {
          id: "ws-northwind",
          accountId: "acc-northwind",
          name: "Northwind Studio",
          slug: "northwind",
          role: "member",
        },
      ]
    : [
        {
          id: "ws-general",
          accountId: "acc-acme",
          name: "Acme Inc",
          slug: "general",
          role: "member",
        },
      ];

const fixtureCapabilities = (
  isPrincipal: boolean,
): IMeResponse["capabilities"] => ({
  principal: isPrincipal,
  cos: isPrincipal,
  library: isPrincipal,
  manageWorkspace: isPrincipal,
  createThread: isPrincipal,
  inviteToThread: isPrincipal,
  linkResources: isPrincipal,
});

const fixtureMe = (mode: IFixtureMode): IMeResponse => {
  const isPrincipal = mode === "principal";
  return {
    user: fixtureUser(isPrincipal),
    account: {
      id: "acc-acme",
      name: "Acme Inc",
      plan: "team",
      seatLimit: 5,
    },
    isPrincipal,
    workspaces: fixtureWorkspaces(isPrincipal),
    capabilities: fixtureCapabilities(isPrincipal),
  };
};

const cloneMessages = (messages: readonly IThreadMessage[]) =>
  messages.map(message => ({ ...message }));

const sandboxLink = (thread: IThreadSummary): IThreadResourceLink => {
  const sandbox = sandboxForWorkspace(thread.workspaceId);
  return {
    threadId: thread.id,
    resourceId: sandbox.id,
    kind: "sandbox",
    name: sandbox.name,
    access: { inspect: true, use: true, write: true },
    addedBy: "u-principal",
    isDefault: sandbox.isDefault,
    status: sandbox.status,
  };
};

const linksFor = (thread: IThreadSummary, links: IThreadResourceLink[]) =>
  links.some(link => link.kind === "sandbox")
    ? structuredClone(links)
    : [sandboxLink(thread), ...structuredClone(links)];

const fixtureThreads = (): Record<string, IFixtureThreadData> => ({
  "t-launch": {
    summary: { ...launchSummary },
    messages: cloneMessages(launchMessages),
    runs: [structuredClone(launchRun)],
    links: linksFor(launchSummary, launchLinks),
  },
  "t-research": {
    summary: { ...researchSummary },
    messages: cloneMessages(researchMessages),
    runs: [],
    links: linksFor(researchSummary, []),
  },
  "t-whatsapp": {
    summary: { ...whatsappSummary },
    messages: cloneMessages(whatsappMessages),
    runs: [],
    links: linksFor(whatsappSummary, []),
  },
  "t-private": {
    summary: { ...privateSummary },
    messages: cloneMessages(privateMessages),
    runs: [],
    links: linksFor(privateSummary, []),
  },
  "t-personal": {
    summary: { ...personalSummary },
    messages: cloneMessages(personalMessages),
    runs: [],
    links: linksFor(personalSummary, []),
  },
  "t-cos": {
    summary: { ...cosSummary },
    messages: cloneMessages(cosMessages),
    runs: [],
    links: linksFor(cosSummary, []),
  },
  "t-northwind": {
    summary: { ...northwindSummary },
    messages: cloneMessages(northwindMessages),
    runs: [],
    links: linksFor(northwindSummary, []),
  },
  "t-northwind-brief": {
    summary: { ...northwindBriefSummary },
    messages: cloneMessages(northwindBriefMessages),
    runs: [],
    links: linksFor(northwindBriefSummary, []),
  },
});

export const createFixtureData = (mode: IFixtureMode = "principal") => {
  const isPrincipal = mode === "principal";
  return {
    mode,
    me: fixtureMe(mode),
    workspaces: {
      "ws-general": isPrincipal ? principalGeneral() : memberWorkspace(),
      "ws-personal": principalPersonal(),
      ...(isPrincipal ? { "ws-northwind": northwindWorkspace() } : {}),
    },
    threads: fixtureThreads(),
    memberThreadIds: {
      principal: ["t-launch", "t-research", "t-whatsapp", "t-private", "t-cos"],
      member: memberThreadIds,
    },
  } satisfies IFixtureData;
};

export const fixtureThreadIds = {
  launch: "t-launch",
  research: "t-research",
  whatsapp: "t-whatsapp",
  privateNotes: "t-private",
  cos: "t-cos",
  personal: "t-personal",
  northwind: "t-northwind",
  northwindBrief: "t-northwind-brief",
};
