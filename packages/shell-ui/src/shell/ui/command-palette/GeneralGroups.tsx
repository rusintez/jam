import * as React from "react";
import {
  ActivityIcon,
  BellRingIcon,
  Building2Icon,
  FolderOpenIcon,
  InboxIcon,
  LibraryIcon,
  Link2Icon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  PanelRightIcon,
  PlusIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  SunMoonIcon,
  UserPlusIcon,
  WrenchIcon,
} from "lucide-react";
import { principalAccounts } from "../../engine/accounts";
import { copyText } from "../../engine/clipboard";
import { canInviteToThreadUi } from "../../engine/permissions";
import { threadPermalink } from "../../engine/routes";
import type { IThemePreference } from "../../engine/theme";
import { openSessionsDialog, togglePerfStats } from "../ui-events";
import type { IPaletteEntry, IPaletteProps } from "./types";

const activeThreadOf = (state: IPaletteProps["state"]) => {
  if (state.activeNav === "cos") return state.snapshot?.thread ?? null;
  return (
    state.snapshot?.thread ??
    state.home?.threads.find(thread => thread.id === state.activeThreadId) ??
    null
  );
};

export const navigationEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { api, capabilities } = props;
  const entries: IPaletteEntry[] = [
    {
      id: "nav-inbox",
      group: "Navigation",
      label: "Go to Inbox",
      keywords: "replies unread",
      icon: <InboxIcon size={15} />,
      onSelect: () => props.run(() => api.selectNav("inbox")),
    },
    {
      id: "nav-drive",
      group: "Navigation",
      label: "Go to Drive",
      keywords: "assets artifacts files",
      icon: <FolderOpenIcon size={15} />,
      onSelect: () => props.run(() => api.selectNav("drive")),
    },
  ];
  if (capabilities.cos) {
    entries.splice(1, 0, {
      id: "nav-cos",
      group: "Navigation",
      label: "Go to CoS",
      keywords: "chief of staff",
      icon: <SparklesIcon size={15} />,
      onSelect: () => props.run(() => api.selectNav("cos")),
    });
  }
  if (capabilities.library) {
    entries.splice(capabilities.cos ? 2 : 0, 0, {
      id: "nav-library",
      group: "Navigation",
      label: "Go to Library",
      keywords: "resources",
      icon: <LibraryIcon size={15} />,
      onSelect: () => props.run(() => api.selectNav("library")),
    });
  }
  return entries;
};

const workspaceSetupEntry = (
  props: IPaletteProps,
  restoreSetup: () => Promise<void>,
): IPaletteEntry => ({
  id: "session-workspace-setup",
  group: "Session",
  label: "Workspace setup",
  keywords: "onboarding checklist setup progress",
  icon: <SparklesIcon size={15} />,
  onSelect: () => props.run(() => restoreSetup()),
});

const testPushEntry = (
  props: IPaletteProps,
  workspaceId: string,
): IPaletteEntry => ({
  id: "session-test-push",
  group: "Session",
  label: "Send test notification",
  keywords: "push web notification",
  icon: <BellRingIcon size={15} />,
  onSelect: () =>
    props.run(async () => {
      await props.transport.testPush?.(workspaceId);
    }),
});

export const sessionEntries = (
  props: IPaletteProps,
  restoreSetup: () => Promise<void>,
): IPaletteEntry[] => {
  const { state, api, capabilities, onSignOut } = props;
  const workspaceId = state.home?.workspace.id;
  const entries: IPaletteEntry[] = [];
  if (capabilities.principal) {
    entries.push(workspaceSetupEntry(props, restoreSetup));
  }
  if (capabilities.manageWorkspace) {
    entries.push({
      id: "session-settings",
      group: "Session",
      label: "Open account settings",
      keywords: "user settings profile workspace team billing",
      icon: <SettingsIcon size={15} />,
      onSelect: () => props.run(() => api.openAccountSettings()),
    });
  }
  entries.push({
    id: "session-sessions",
    group: "Session",
    label: "Devices & sessions",
    keywords: "security logout devices",
    icon: <WrenchIcon size={15} />,
    onSelect: () =>
      props.run(() => {
        openSessionsDialog();
      }),
  });
  if (props.transport.testPush && workspaceId) {
    entries.push(testPushEntry(props, workspaceId));
  }
  entries.push({
    id: "session-sign-out",
    group: "Session",
    label: "Sign out / switch user",
    keywords: "logout account user",
    icon: <LogOutIcon size={15} />,
    onSelect: () => props.run(onSignOut),
  });
  return entries;
};

export const appearanceEntries = (
  props: IPaletteProps,
  preference: IThemePreference,
  setPreference: (preference: IThemePreference) => void,
): IPaletteEntry[] => [
  {
    id: "theme-light",
    group: "Appearance",
    label: "Use light theme",
    icon: <SunIcon size={15} />,
    selected: preference === "light",
    onSelect: () => props.run(() => setPreference("light")),
  },
  {
    id: "theme-dark",
    group: "Appearance",
    label: "Use dark theme",
    icon: <MoonIcon size={15} />,
    selected: preference === "dark",
    onSelect: () => props.run(() => setPreference("dark")),
  },
  {
    id: "theme-system",
    group: "Appearance",
    label: "Match system theme",
    icon: <SunMoonIcon size={15} />,
    selected: preference === "system",
    onSelect: () => props.run(() => setPreference("system")),
  },
  {
    id: "appearance-fps",
    group: "Appearance",
    label: "Toggle FPS counter",
    keywords: "performance frame rate stats ms monitor hud",
    icon: <ActivityIcon size={15} />,
    onSelect: () =>
      props.run(() => {
        togglePerfStats();
      }),
  },
];

export const accountEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { state, api } = props;
  const me = state.me;
  if (!me) return [];
  const accounts = principalAccounts(me.workspaces);
  if (!accounts.length && !me.isPrincipal) return [];
  const entries: IPaletteEntry[] = accounts.map(account => ({
    id: `account-${account.id}`,
    group: "Accounts",
    label: `Switch to account: ${account.name}`,
    title: account.name,
    keywords: `${account.role} ${account.slug} switch account`,
    icon: <Building2Icon size={15} />,
    selected: account.id === state.home?.workspace.id,
    onSelect: () => props.run(() => api.selectAccount(account.id)),
  }));
  if (me.isPrincipal) {
    entries.push({
      id: "account-new",
      group: "Accounts",
      label: "New account",
      keywords: "create workspace account",
      icon: <PlusIcon size={15} />,
      onSelect: () => props.run(() => api.openNewAccount()),
    });
  }
  return entries;
};

const copyThreadLinkEntry = (
  props: IPaletteProps,
  thread: NonNullable<ReturnType<typeof activeThreadOf>>,
): IPaletteEntry => ({
  id: "thread-copy-link",
  group: "Current thread",
  label: "Copy current thread link",
  icon: <Link2Icon size={15} />,
  onSelect: () =>
    props.run(async () => {
      const url = threadPermalink(
        globalThis.location?.origin ?? "",
        thread.workspaceId,
        thread.id,
      );
      const ok = await copyText(url);
      if (!ok) throw new Error("Could not copy thread link");
    }),
});

const threadSettingEntries = (
  props: IPaletteProps,
  thread: NonNullable<ReturnType<typeof activeThreadOf>>,
): IPaletteEntry[] => {
  const { state, api } = props;
  const entries: IPaletteEntry[] = [];
  if (state.activeNav === "thread" || state.activeNav === "cos") {
    entries.push({
      id: "thread-context",
      group: "Current thread",
      label: "Toggle thread context",
      keywords: "participants assets schedules",
      icon: <PanelRightIcon size={15} />,
      onSelect: () => props.run(() => api.toggleContext()),
    });
  }
  entries.push(
    {
      id: "thread-settings",
      group: "Current thread",
      label: "Open thread settings",
      keywords: "rename thread details participants workspaces assets",
      icon: <SettingsIcon size={15} />,
      onSelect: () => props.run(() => api.openThreadSettings(thread.id)),
    },
    {
      id: "thread-studio",
      group: "Current thread",
      label: "Toggle Studio",
      keywords: "artifacts preview comments",
      icon: <MonitorIcon size={15} />,
      onSelect: () => props.run(() => api.toggleStudio()),
    },
  );
  return entries;
};

export const currentThreadEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const thread = activeThreadOf(props.state);
  if (!thread) return [];
  const entries = [
    copyThreadLinkEntry(props, thread),
    ...threadSettingEntries(props, thread),
  ];
  if (canInviteToThreadUi(thread, props.capabilities)) {
    entries.push({
      id: "thread-invite",
      group: "Current thread",
      label: "Invite people to this thread",
      keywords: "share members add",
      icon: <UserPlusIcon size={15} />,
      onSelect: () => props.run(() => props.api.openInvite()),
    });
  }
  return entries;
};
