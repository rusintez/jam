import type {
  IProject,
  IThreadResourceLink,
  IThreadRun,
  IThreadSummary,
  IWorkspace,
} from "@uikit/shell-api/contracts";

export const T = 1_765_000_000_000;
export const threadId = (id: string) => id;

export const workspaceGeneral: IWorkspace = {
  id: "ws-general",
  accountId: "acc-acme",
  name: "Acme Inc",
  slug: "general",
};

export const workspacePersonal: IWorkspace = {
  id: "ws-personal",
  accountId: "acc-acme",
  name: "Personal",
  slug: "personal",
};

export const projects: IProject[] = [
  {
    id: "proj-launch",
    workspaceId: "ws-general",
    name: "Launch",
    createdAt: T - 9_000,
  },
  {
    id: "proj-research",
    workspaceId: "ws-general",
    name: "Research",
    createdAt: T - 8_000,
  },
];

export const principalCollaborator = {
  userId: "u-principal",
  name: "Avery Quinn",
  picture: null,
};
export const memberCollaborator = {
  userId: "u-member",
  name: "Jordan Lee",
  picture: null,
};

export const baseSummary = (
  id: string,
  title: string,
  patch: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id: threadId(id),
  workspaceId: "ws-general",
  projectId: null,
  kind: "thread",
  title,
  readOnly: false,
  createdBy: "u-principal",
  lastMessageAt: T,
  lastSummary: "",
  lastAuthorName: "Astra",
  collaborators: [principalCollaborator],
  createdAt: T - 10_000,
  ...patch,
});

export const launchSummary = baseSummary("t-launch", "Launch plan", {
  projectId: "proj-launch",
  lastMessageAt: T + 4_000,
  lastSummary: "I drafted a 3-step launch checklist and linked the jam board.",
  collaborators: [principalCollaborator, memberCollaborator],
});

export const researchSummary = baseSummary(
  "t-research",
  "Customer interview synthesis",
  {
    projectId: "proj-research",
    lastMessageAt: T + 2_000,
    lastSummary:
      "Three interviews point to onboarding time as the top friction.",
    collaborators: [principalCollaborator],
  },
);

export const whatsappSummary = baseSummary(
  "t-whatsapp",
  "WhatsApp: design sync",
  {
    readOnly: true,
    lastMessageAt: T + 1_000,
    lastSummary: "Imported conversation · 14 messages.",
    lastAuthorName: "Imported · Sofia",
    collaborators: [principalCollaborator, memberCollaborator],
    createdBy: "u-system",
  },
);

export const privateSummary = baseSummary("t-private", "Owner notes", {
  lastMessageAt: T,
  lastSummary: "Private notes for the principal.",
  collaborators: [principalCollaborator],
});

export const cosSummary = baseSummary("t-cos", "Chief of Staff", {
  kind: "cos",
  title: "Chief of Staff",
  lastMessageAt: T + 5_000,
  lastSummary: "Your inbox is current. Two threads need a reply.",
  collaborators: [principalCollaborator],
});

export const launchRun: IThreadRun = {
  id: "run-launch-1",
  threadId: "t-launch",
  requestId: "req-launch-1",
  status: "completed",
  startedAt: T + 1_500,
  finishedAt: T + 4_000,
  error: null,
  parts: [
    {
      type: "thought",
      text: "Break the launch into owners and dates.",
      status: "done",
    },
    {
      type: "tool",
      callId: "tool-jam-1",
      name: "jam.read_board",
      status: "done",
      input: '{"board":"launch"}',
      output: "3 sections, 8 sticky notes",
    },
  ],
};

export const launchLinks: IThreadResourceLink[] = [
  {
    threadId: "t-launch",
    resourceId: "res-jam-launch",
    kind: "jam_board",
    name: "Launch jam board",
    access: { inspect: true, use: true, write: true },
    addedBy: "u-principal",
  },
  {
    threadId: "t-launch",
    resourceId: "res-gmail",
    kind: "connector",
    name: "Gmail · founder@acme.test",
    access: { inspect: true, use: true, write: false },
    addedBy: "u-principal",
  },
  {
    threadId: "t-launch",
    resourceId: "sb-general",
    kind: "sandbox",
    name: "Workspace sandbox",
    access: { inspect: true, use: true, write: true },
    addedBy: "u-principal",
    isDefault: true,
    status: "ready",
  },
];

export const personalSummary = baseSummary(
  "t-personal",
  "Personal scratchpad",
  {
    workspaceId: "ws-personal",
    lastSummary: "Ideas for the weekend.",
    lastMessageAt: T + 500,
  },
);
