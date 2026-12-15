import type {
  IProject,
  IThreadMessage,
  IThreadSummary,
  IWorkspace,
} from "@uikit/shell-api/contracts";
import { T, principalCollaborator } from "./fixture-seed";

export const workspaceNorthwind: IWorkspace = {
  id: "ws-northwind",
  accountId: "acc-northwind",
  name: "Northwind Studio",
  slug: "northwind",
};

export const mayaCollaborator = {
  userId: "u-maya",
  name: "Maya Chen",
  picture: null,
};

export const projectNorthwind: IProject = {
  id: "proj-northwind",
  workspaceId: workspaceNorthwind.id,
  name: "Rebrand",
  createdAt: T - 7_000,
};

const northwindBase = (
  id: string,
  title: string,
  patch: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id,
  workspaceId: workspaceNorthwind.id,
  projectId: projectNorthwind.id,
  kind: "thread",
  title,
  readOnly: false,
  createdBy: "u-maya",
  lastMessageAt: T + 2_000,
  lastSummary: "",
  lastAuthorName: "Avery Quinn",
  collaborators: [mayaCollaborator, principalCollaborator],
  createdAt: T - 6_000,
  ...patch,
});

export const northwindSummary = northwindBase(
  "t-northwind",
  "Northwind rebrand review",
  {
    lastSummary:
      "On it — I'll leave comments on the type scale and share my notes here.",
  },
);

export const northwindBriefSummary = northwindBase(
  "t-northwind-brief",
  "Northwind shared brief",
  {
    readOnly: true,
    createdBy: "u-system",
    lastMessageAt: T + 1_000,
    lastSummary: "Imported design brief · 14 pages.",
    lastAuthorName: "Maya Chen",
  },
);

const guestMessage = (
  id: string,
  messageThreadId: string,
  seq: number,
  text: string,
  authorName: string,
  authorId: string,
): IThreadMessage => ({
  id,
  threadId: messageThreadId,
  seq,
  authorKind: "user",
  authorId,
  authorName,
  parts: [{ type: "text", text }],
  createdAt: T + seq * 1_000,
});

export const northwindMessages: IThreadMessage[] = [
  guestMessage(
    "m-northwind-1",
    northwindSummary.id,
    1,
    "Can you review the rebrand direction before Friday? The type scale and color notes are in the brief.",
    "Maya Chen",
    "u-maya",
  ),
  guestMessage(
    "m-northwind-2",
    northwindSummary.id,
    2,
    "On it — I'll leave comments on the type scale and share my notes here.",
    "Avery Quinn",
    "u-principal",
  ),
];

export const northwindBriefMessages: IThreadMessage[] = [
  guestMessage(
    "m-northwind-brief-1",
    northwindBriefSummary.id,
    1,
    "Imported design brief · 14 pages. Read-only reference context for the Northwind rebrand review.",
    "Maya Chen",
    "u-maya",
  ),
];
