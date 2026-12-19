import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter as SidebarFooterRoot,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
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
import { unreadInboxCount } from "../../engine/inbox";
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
import { Avatar } from "../avatar";
import { ProjectList } from "./Projects";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { SessionsDialog } from "../SessionsDialog";
import { PanelResizer } from "../panel-resizer";
import {
  clampSidebarWidth,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from "../../engine/sidebar";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const NAV_META = {
  inbox: { label: "Inbox", icon: <InboxIcon size={15} /> },
  cos: { label: "CoS", icon: <SparklesIcon size={15} /> },
  library: { label: "Library", icon: <LibraryIcon size={15} /> },
  drive: { label: "Drive", icon: <FolderOpenIcon size={15} /> },
} as const;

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
    <SidebarGroup className="shell-sidebar-nav-group">
      <SidebarGroupContent>
        <SidebarMenu className="shell-sidebar-nav">
          {visibleNavItems(capabilities).map(item => {
            const meta = NAV_META[item];
            const active = state.activeNav === item;
            return (
              <SidebarMenuItem key={item}>
                <SidebarMenuButton
                  className="shell-nav-item"
                  isActive={active}
                  aria-current={active ? "page" : undefined}
                  tooltip={meta.label}
                  onClick={() => api.selectNav(item)}
                >
                  <span className="shell-nav-icon">{meta.icon}</span>
                  <span>{meta.label}</span>
                  {item === "inbox" && inboxCount > 0 ? (
                    <span className="shell-nav-count">{inboxCount}</span>
                  ) : null}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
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

function AppearanceItems({
  preference,
  onAction,
}: {
  preference: IThemePreference;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Appearance</DropdownMenuLabel>
      {THEME_OPTIONS.map(option => (
        <DropdownMenuItem
          key={option.value}
          onClick={() => onAction(`theme:${option.value}`)}
        >
          {option.icon}
          {option.label}
          {preference === option.value ? (
            <CheckIcon
              className="shell-profile-check"
              size={14}
              aria-hidden="true"
            />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

type IPushControls = ReturnType<typeof usePushNotifications>;

function NotificationItems({
  push,
  onAction,
}: {
  push: IPushControls;
  onAction: (value: string) => void;
}) {
  let body: React.ReactNode;
  if (!push.supported) {
    body = (
      <DropdownMenuItem disabled>
        {push.needsIosInstall
          ? "Add to Home Screen to enable"
          : "Not supported here"}
      </DropdownMenuItem>
    );
  } else if (push.permission === "denied") {
    body = <DropdownMenuItem disabled>Blocked in browser</DropdownMenuItem>;
  } else if (!push.configured) {
    body = <DropdownMenuItem disabled>Not configured</DropdownMenuItem>;
  } else if (push.subscribed) {
    body = (
      <>
        <DropdownMenuItem onClick={() => onAction("notifications:test")}>
          <BellRingIcon size={14} />
          Send test notification
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction("notifications:disable")}>
          <BellOffIcon size={14} />
          Turn off notifications
        </DropdownMenuItem>
      </>
    );
  } else {
    body = (
      <DropdownMenuItem onClick={() => onAction("notifications:enable")}>
        <BellIcon size={14} />
        Enable notifications
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Notifications</DropdownMenuLabel>
      {body}
    </DropdownMenuGroup>
  );
}

function ProfileMenuContent({
  preference,
  push,
  onAction,
}: {
  preference: IThemePreference;
  push: IPushControls;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuContent
      className="shell-profile-menu"
      side="top"
      align="start"
      sideOffset={8}
    >
      <AppearanceItems preference={preference} onAction={onAction} />
      <DropdownMenuSeparator className="shell-menu-separator" />
      <NotificationItems push={push} onAction={onAction} />
      <DropdownMenuSeparator className="shell-menu-separator" />
      <DropdownMenuItem onClick={() => onAction("sessions")}>
        <MonitorIcon size={14} />
        Devices &amp; sessions
      </DropdownMenuItem>
      <DropdownMenuSeparator className="shell-menu-separator" />
      <DropdownMenuItem onClick={() => onAction("signout")}>
        <LogOutIcon size={14} />
        Sign out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

function ProfileMenu({
  me,
  role,
  transport,
  onSignOut,
  onSessions,
  onError,
}: {
  me: NonNullable<ShellState["me"]>;
  role: string;
  transport?: IShellTransport;
  onSignOut: () => Promise<void>;
  onSessions: () => void;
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
    if (value === "sessions") onSessions();
    if (value === "signout") void onSignOut();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="shell-profile-trigger"
        aria-label={`Account: ${me.user.name}`}
      >
        <ProfileBody
          name={me.user.name}
          picture={me.user.picture}
          role={role}
        />
      </DropdownMenuTrigger>
      <ProfileMenuContent
        preference={preference}
        push={push}
        onAction={onAction}
      />
    </DropdownMenu>
  );
}

function SidebarProfileFooter({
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
  const [sessionsOpen, setSessionsOpen] = React.useState(false);
  const { isMobile, setOpenMobile } = useSidebar();
  const me = state.me;
  if (!me) return null;
  const role = isPrincipal ? "Account principal" : "Workspace member";
  const openSessions = () => {
    if (isMobile) setOpenMobile(false);
    setSessionsOpen(true);
  };
  return (
    <>
      <ProfileMenu
        me={me}
        role={role}
        transport={transport}
        onSignOut={onSignOut}
        onSessions={openSessions}
        onError={onError}
      />
      {sessionsOpen && transport ? (
        <SessionsDialog
          transport={transport}
          onClose={() => setSessionsOpen(false)}
        />
      ) : null}
    </>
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

function SidebarWorkspaceHeader({
  state,
  api,
  isPrincipal,
}: {
  state: ShellState;
  api: ShellApi;
  isPrincipal: boolean;
}) {
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  return (
    <SidebarHeader className="shell-sidebar-header">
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
    </SidebarHeader>
  );
}

function SidebarProjects({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  return (
    <SidebarGroup className="shell-sidebar-projects-group">
      <SidebarGroupContent>
        <ProjectList state={state} api={api} transport={transport} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function SidebarMainContent({
  state,
  api,
  transport,
  canCreateThread,
  isPrincipal,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  canCreateThread: boolean;
  isPrincipal: boolean;
}) {
  return (
    <SidebarContent className="shell-sidebar-content">
      <SidebarNav
        state={state}
        api={api}
        inboxCount={unreadInboxCount(state.home)}
      />
      <NewThreadButton api={api} visible={canCreateThread} />
      {!isPrincipal ? (
        <p className="shell-access-note" role="note">
          Member access — CoS, Library, invites, and resource linking are
          unavailable in this workspace.
        </p>
      ) : null}
      <SidebarProjects state={state} api={api} transport={transport} />
    </SidebarContent>
  );
}

function SidebarResizeHandle({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  return (
    <PanelResizer
      width={state.sidebarWidth}
      min={SIDEBAR_MIN_WIDTH}
      max={SIDEBAR_MAX_WIDTH}
      side="left"
      label="Resize sidebar"
      className="shell-sidebar-resizer"
      clamp={clampSidebarWidth}
      onResize={api.setSidebarWidth}
    />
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
    <SidebarRoot collapsible="offcanvas" className="shell-sidebar-root">
      <SidebarWorkspaceHeader
        state={state}
        api={api}
        isPrincipal={isPrincipal}
      />
      <SidebarMainContent
        state={state}
        api={api}
        transport={transport}
        canCreateThread={capabilities.createThread}
        isPrincipal={isPrincipal}
      />
      <SidebarFooterRoot className="shell-sidebar-footer">
        <SidebarProfileFooter
          state={state}
          isPrincipal={isPrincipal}
          transport={transport}
          onSignOut={onSignOut}
          onError={message => api.setError(message)}
        />
      </SidebarFooterRoot>
      <SidebarResizeHandle state={state} api={api} />
    </SidebarRoot>
  );
}
