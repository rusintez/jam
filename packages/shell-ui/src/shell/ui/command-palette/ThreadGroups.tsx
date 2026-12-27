import * as React from "react";
import type { IProject, IThreadSummary } from "@uikit/shell-api/contracts";
import {
  ArchiveIcon,
  FolderIcon,
  LockIcon,
  MailCheckIcon,
  MailIcon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { inboxUnread, sortInbox } from "../../engine/inbox";
import { acknowledgeInbox, openInboxRow } from "../inbox-actions";
import { openProjectDialog } from "../ui-events";
import type { IPaletteEntry, IPaletteProps } from "./types";

const latestThreadForProject = (
  threads: readonly IThreadSummary[],
  projectId: string,
) =>
  threads
    .filter(thread => thread.projectId === projectId)
    .toSorted(
      (left, right) =>
        (right.lastMessageAt ?? right.createdAt) -
        (left.lastMessageAt ?? left.createdAt),
    )[0] ?? null;

const inboxEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, transport, api } = props;
  const home = state.home;
  if (!home) return [];
  const unread = sortInbox(home.inbox).filter(row => inboxUnread(home, row));
  if (unread.length === 0) return [];
  return [
    {
      id: "inbox-mark-all-read",
      group: "Inbox",
      label: `Mark all inbox as read (${unread.length})`,
      keywords: "inbox unread clear notifications",
      icon: <MailCheckIcon size={15} />,
      onSelect: () =>
        props.run(() => {
          for (const row of unread) {
            acknowledgeInbox(api, transport, row.threadId, row.lastMessageAt);
          }
        }),
    },
    ...unread.map(row => ({
      id: `inbox-${row.threadId}`,
      group: "Inbox",
      label: `Open unread thread: ${row.threadTitle}`,
      title: row.threadTitle,
      hint: row.lastSummary,
      keywords: `${row.lastAuthorName ?? ""} ${row.lastSummary} unread thread`,
      icon: <MailIcon size={15} />,
      onSelect: () => props.run(() => openInboxRow(api, transport, home, row)),
    })),
  ];
};

const projectEntries = (
  props: IPaletteProps,
  project: IProject,
  latest: IThreadSummary | null,
): IPaletteEntry[] => {
  const principal = props.capabilities.principal;
  const entries: IPaletteEntry[] = [];
  if (latest) {
    entries.push({
      id: `project-open-${project.id}`,
      group: "Projects",
      label: `Open project: ${project.name}`,
      title: project.name,
      hint: latest.title,
      keywords: `${latest.title} latest thread`,
      icon: <FolderIcon size={15} />,
      onSelect: () => props.run(() => props.api.openThread(latest.id)),
    });
  }
  if (principal) {
    entries.push(
      {
        id: `project-edit-${project.id}`,
        group: "Projects",
        label: `Edit project: ${project.name}`,
        title: project.name,
        keywords: "rename project appearance",
        icon: <PencilIcon size={15} />,
        onSelect: () =>
          props.run(() => openProjectDialog({ kind: "edit", project })),
      },
      {
        id: `project-archive-${project.id}`,
        group: "Projects",
        label: `Archive project: ${project.name}`,
        title: project.name,
        keywords: "archive remove project",
        icon: <ArchiveIcon size={15} />,
        onSelect: () =>
          props.run(() => openProjectDialog({ kind: "archive", project })),
      },
    );
  }
  return entries;
};

const projectGroupEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, capabilities } = props;
  const home = state.home;
  if (!home) return [];
  const entries: IPaletteEntry[] = [];
  if (capabilities.principal) {
    entries.push({
      id: "project-new",
      group: "Projects",
      label: "New project",
      keywords: "create folder group",
      icon: <PlusIcon size={15} />,
      onSelect: () => props.run(() => openProjectDialog({ kind: "new" })),
    });
  }
  for (const project of home.projects) {
    entries.push(
      ...projectEntries(
        props,
        project,
        latestThreadForProject(home.threads, project.id),
      ),
    );
  }
  return entries;
};

const threadEntry = (
  props: IPaletteProps,
  thread: IThreadSummary,
  projectName: string | null,
): IPaletteEntry => ({
  id: `thread-${thread.id}`,
  group: "Threads",
  label: `Open thread: ${thread.title}`,
  title: thread.title,
  hint: projectName ?? "Unfiled",
  keywords: `${projectName ?? ""} ${thread.lastSummary ?? ""} thread`,
  icon: <MessageSquareIcon size={15} />,
  selected:
    props.state.activeNav === "thread" &&
    props.state.activeThreadId === thread.id,
  onSelect: () => props.run(() => props.api.openThread(thread.id)),
});

const threadListEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, api, capabilities } = props;
  const home = state.home;
  if (!home) return [];
  const entries: IPaletteEntry[] = capabilities.createThread
    ? [
        {
          id: "new-thread",
          group: "Threads",
          label: "New thread",
          keywords: "create start chat",
          icon: <MessageSquarePlusIcon size={15} />,
          onSelect: () => props.run(() => api.openNewThread()),
        },
      ]
    : [];
  const projectNames = new Map(
    home.projects.map(project => [project.id, project.name]),
  );
  const threads = home.threads.toSorted(
    (left, right) =>
      (right.lastMessageAt ?? right.createdAt) -
      (left.lastMessageAt ?? left.createdAt),
  );
  for (const thread of threads) {
    const projectName = thread.projectId
      ? (projectNames.get(thread.projectId) ?? null)
      : null;
    entries.push(threadEntry(props, thread, projectName));
  }
  return entries;
};

const sharedThreadListEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, api, sharedThreads } = props;
  const entries = sharedThreads.toSorted(
    (left, right) =>
      (right.thread.lastMessageAt ?? right.thread.createdAt) -
      (left.thread.lastMessageAt ?? left.thread.createdAt),
  );
  return entries.map(({ thread, workspace, projectName }) => ({
    id: `shared-thread-${thread.id}`,
    group: "Shared",
    label: `Open shared thread: ${thread.title}`,
    title: thread.title,
    hint: workspace.name,
    keywords: `${workspace.name} ${projectName ?? ""} ${thread.lastSummary ?? ""} shared thread`,
    icon: <LockIcon size={15} />,
    selected:
      state.activeNav === "thread" && state.activeThreadId === thread.id,
    onSelect: () => props.run(() => api.openSharedThread(thread.id)),
  }));
};

export const threadEntries = (props: IPaletteProps): IPaletteEntry[] => [
  ...inboxEntries(props),
  ...projectGroupEntries(props),
  ...threadListEntries(props),
  ...sharedThreadListEntries(props),
];
