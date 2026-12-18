import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import {
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  CheckIcon,
  ChevronsUpDownIcon,
  FolderOpenIcon,
  InboxIcon,
  LibraryIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  PlusIcon,
  SparklesIcon,
  SunIcon,
} from "lucide-react";
import { shell } from "../../shell";
import {
  parseThemePreference,
  type IThemePreference,
} from "../../engine/theme";
import { useShellTheme } from "../theme";
import { usePushNotifications } from "../usePushNotifications";
import type { IShellTransport } from "../../transport/types";
import {
  capabilitiesForWorkspace,
  visibleNavItems,
} from "../../engine/permissions";
import { groupThreads } from "../../engine/threads";
import { Avatar } from "../avatar";
import { ThreadRow } from "./ThreadRow";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const NAV_META = {
  inbox: { label: "Inbox", icon: <InboxIcon size={15} /> },
  cos: { label: "CoS", icon: <SparklesIcon size={15} /> },
  library: { label: "Library", icon: <LibraryIcon size={15} /> },
  drive: { label: "Drive", icon: <FolderOpenIcon size={15} /> },
} as const;

function ProjectList({ state, api }: { state: ShellState; api: ShellApi }) {
  const home = state.home;
  if (!home) return null;
  const groups = groupThreads(home.projects, home.threads);
  return (
    <nav className="shell-projects" aria-label="Projects and threads">
      {groups.length === 0 ? (
        <p className="shell-sidebar-empty">No threads yet.</p>
      ) : null}
      {groups.map(group => (
        <Collapsible
          className="shell-project-group"
          key={group.project?.id ?? "ungrouped"}
          defaultOpen
        >
          <CollapsibleTrigger className="shell-project-trigger">
            <span className="shell-project-title">
              {group.project ? group.project.name : "Unfiled"}
            </span>
          </CollapsibleTrigger>
          <CollapsiblePanel className="shell-project-panel">
            <div className="shell-project-threads">
              {group.threads.map(thread => (
                <ThreadRow
                  key={thread.id}
                  thread={thread}
                  active={
                    state.activeNav === "thread" &&
                    state.activeThreadId === thread.id
                  }
                  onOpen={() => api.openThread(thread.id)}
                />
              ))}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      ))}
    </nav>
  );
}

function SidebarNav({
  state,
  api,
  inboxCount,
}: {
  state: ShellState;
  api: ShellApi;
  inboxCount: number;
}) {
  const me = state.me;
  if (!me) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  return (
    <div className="shell-sidebar-nav">
      {visibleNavItems(capabilities).map(item => {
        const meta = NAV_META[item];
        const active = state.activeNav === item;
        return (
          <Button
            key={item}
            className="shell-nav-item"
            aria-current={active ? "page" : undefined}
            onClick={() => api.selectNav(item)}
          >
            <span className="shell-nav-icon">{meta.icon}</span>
            <span>{meta.label}</span>
            {item === "inbox" ? (
              <span className="shell-nav-count">{inboxCount}</span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: <SunIcon size={14} /> },
  { value: "dark", label: "Dark", icon: <MoonIcon size={14} /> },
  { value: "system", label: "System", icon: <MonitorIcon size={14} /> },
] as const;

function ProfileBody({
  name,
  picture,
  role,
}: {
  name: string;
  picture?: string | null;
  role: string;
}) {
  return (
    <>
      <Avatar name={name} picture={picture} small />
      <div className="shell-sidebar-user">
        <strong>{name}</strong>
        <span>{role}</span>
      </div>
      <ChevronsUpDownIcon
        className="shell-profile-switch"
        size={14}
        aria-hidden="true"
      />
    </>
  );
}

function AppearanceItems({ preference }: { preference: IThemePreference }) {
  return (
    <MenuGroup>
      <MenuGroupLabel>Appearance</MenuGroupLabel>
      {THEME_OPTIONS.map(option => (
        <MenuItem key={option.value} value={`theme:${option.value}`}>
          <MenuItemIcon>{option.icon}</MenuItemIcon>
          {option.label}
          {preference === option.value ? (
            <CheckIcon
              className="shell-profile-check"
              size={14}
              aria-hidden="true"
            />
          ) : null}
        </MenuItem>
      ))}
    </MenuGroup>
  );
}

type IPushControls = ReturnType<typeof usePushNotifications>;

function NotificationItems({ push }: { push: IPushControls }) {
  let body: React.ReactNode;
  if (!push.supported) {
    body = (
      <MenuItem value="notifications:noop">
        {push.needsIosInstall
          ? "Add to Home Screen to enable"
          : "Not supported here"}
      </MenuItem>
    );
  } else if (push.permission === "denied") {
    body = <MenuItem value="notifications:noop">Blocked in browser</MenuItem>;
  } else if (!push.configured) {
    body = <MenuItem value="notifications:noop">Not configured</MenuItem>;
  } else if (push.subscribed) {
    body = (
      <>
        <MenuItem value="notifications:test">
          <MenuItemIcon>
            <BellRingIcon size={14} />
          </MenuItemIcon>
          Send test notification
        </MenuItem>
        <MenuItem value="notifications:disable">
          <MenuItemIcon>
            <BellOffIcon size={14} />
          </MenuItemIcon>
          Turn off notifications
        </MenuItem>
      </>
    );
  } else {
    body = (
      <MenuItem value="notifications:enable">
        <MenuItemIcon>
          <BellIcon size={14} />
        </MenuItemIcon>
        Enable notifications
      </MenuItem>
    );
  }
  return (
    <MenuGroup>
      <MenuGroupLabel>Notifications</MenuGroupLabel>
      {body}
    </MenuGroup>
  );
}

function ProfileMenuContent({
  preference,
  push,
}: {
  preference: IThemePreference;
  push: IPushControls;
}) {
  return (
    <MenuContent
      className="shell-profile-menu"
      side="top"
      align="start"
      sideOffset={8}
      collisionPadding={10}
    >
      <AppearanceItems preference={preference} />
      <MenuSeparator className="shell-menu-separator" />
      <NotificationItems push={push} />
      <MenuSeparator className="shell-menu-separator" />
      <MenuItem value="signout">
        <MenuItemIcon>
          <LogOutIcon size={14} />
        </MenuItemIcon>
        Sign out
      </MenuItem>
    </MenuContent>
  );
}

function ProfileMenu({
  me,
  role,
  transport,
  onSignOut,
  onError,
}: {
  me: NonNullable<ShellState["me"]>;
  role: string;
  transport?: IShellTransport;
  onSignOut: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { preference, setPreference } = useShellTheme();
  const push = usePushNotifications(transport, onError);
  const onAction = (value: string) => {
    if (value.startsWith("theme:")) {
      setPreference(parseThemePreference(value.slice("theme:".length)));
      return;
    }
    if (value === "notifications:enable") void push.enable();
    if (value === "notifications:disable") void push.disable();
    if (value === "notifications:test") void push.test();
    if (value === "signout") void onSignOut();
  };
  return (
    <Menu onAction={onAction}>
      <MenuTrigger
        className="shell-profile-trigger"
        aria-label={`Account: ${me.user.name}`}
      >
        <ProfileBody
          name={me.user.name}
          picture={me.user.picture}
          role={role}
        />
      </MenuTrigger>
      <ProfileMenuContent preference={preference} push={push} />
    </Menu>
  );
}

function SidebarFooter({
  state,
  isPrincipal,
  transport,
  onSignOut,
  onError,
}: {
  state: ShellState;
  isPrincipal: boolean;
  transport?: IShellTransport;
  onSignOut: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const me = state.me;
  if (!me) return null;
  const role = isPrincipal ? "Account principal" : "Workspace member";
  return (
    <div className="shell-sidebar-footer">
      <ProfileMenu
        me={me}
        role={role}
        transport={transport}
        onSignOut={onSignOut}
        onError={onError}
      />
    </div>
  );
}

function NewThreadButton({
  api,
  visible,
}: {
  api: ShellApi;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <Button
      className="shell-new-thread-button"
      onClick={() => api.openNewThread()}
    >
      <PlusIcon size={14} aria-hidden="true" />
      New thread
    </Button>
  );
}

function ThreadList({ state, api }: { state: ShellState; api: ShellApi }) {
  return (
    <ScrollArea className="shell-sidebar-scroll">
      <ScrollAreaViewport className="shell-sidebar-scroll-viewport">
        <ScrollAreaContent className="shell-sidebar-scroll-content">
          <ProjectList state={state} api={api} />
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="vertical" className="shell-scrollbar">
        <ScrollAreaThumb className="shell-scrollbar-thumb" />
      </ScrollAreaScrollbar>
    </ScrollArea>
  );
}

export function Sidebar({
  state,
  api,
  transport,
  onSignOut,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onSignOut: () => Promise<void>;
}) {
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  const capabilities = capabilitiesForWorkspace(me, home);
  const isPrincipal = capabilities.principal;
  return (
    <div className="shell-sidebar-inner">
      <WorkspaceSwitcher
        workspaces={me.workspaces}
        currentId={home.workspace.id}
        currentName={home.workspace.name}
        currentImageUrl={home.workspace.imageUrl}
        isPrincipal={isPrincipal}
        onSelect={workspaceId => api.selectWorkspace(workspaceId)}
        onSettings={() => api.openWorkspaceSettings()}
        onNew={() => api.openNewWorkspace()}
      />
      {!isPrincipal ? (
        <p className="shell-access-note" role="note">
          Member access — CoS, Library, invites, and resource linking are
          unavailable in this workspace.
        </p>
      ) : null}
      <SidebarNav state={state} api={api} inboxCount={home.inbox.length} />
      <NewThreadButton api={api} visible={capabilities.createThread} />
      <ThreadList state={state} api={api} />
      <SidebarFooter
        state={state}
        isPrincipal={isPrincipal}
        transport={transport}
        onSignOut={onSignOut}
        onError={message => api.setError(message)}
      />
    </div>
  );
}
