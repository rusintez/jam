import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  ChevronsUpDownIcon,
  FolderOpenIcon,
  InboxIcon,
  LibraryIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
  SunMoonIcon,
} from "lucide-react";
import { SHELL_BUILD_ID, SHELL_BUILD_LABEL } from "../../../app/build-info";
import { unreadInboxCount } from "../../engine/inbox";
import { shell } from "../../shell";
import {
  parseThemePreference,
  type IThemePreference,
} from "../../engine/theme";
import { useShellTheme } from "../theme";
import { usePushNotifications } from "../usePushNotifications";
import { onSessionsDialog } from "../ui-events";
import type { IShellTransport } from "../../transport/types";
import {
  capabilitiesForAccount,
  visibleNavItems,
} from "../../engine/permissions";
import { Avatar } from "../avatar";
import { ProjectList } from "./Projects";
import { AccountSwitcher } from "./AccountSwitcher";
import { SharedWithYou } from "./SharedWithYou";
import {
  SidebarKeyboardProvider,
  sidebarRouteRowKey,
  sidebarRowKeys,
  useSidebarKeyboardContext,
} from "./SidebarKeyboard";
import { SessionsDialog } from "../SessionsDialog";
import { WorkspaceSetupCard } from "../setup/WorkspaceSetupCard";
import { useWorkspaceSetup } from "../setup/WorkspaceSetupProvider";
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
  const keyboard = useSidebarKeyboardContext();
  const me = state.me;
  if (!me) return null;
  const capabilities = capabilitiesForAccount(me, state.home);
  return (
    <SidebarGroup className="shell-sidebar-nav-group gap-0 p-0">
      <SidebarGroupContent>
        <SidebarMenu>
          {visibleNavItems(capabilities).map(item => {
            const meta = NAV_META[item];
            const active = state.activeNav === item;
            return (
              <SidebarMenuItem key={item}>
                <SidebarMenuButton
                  isActive={active}
                  className={item === "inbox" ? "pr-8" : undefined}
                  {...keyboard.rowProps(sidebarRowKeys.nav(item), "nav")}
                  aria-current={active ? "page" : undefined}
                  tooltip={meta.label}
                  onClick={() => api.selectNav(item)}
                >
                  {meta.icon}
                  <span>{meta.label}</span>
                </SidebarMenuButton>
                {item === "inbox" && inboxCount > 0 ? (
                  <SidebarMenuBadge>{inboxCount}</SidebarMenuBadge>
                ) : null}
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

function ProfileTrigger({
  name,
  picture,
  role,
  ...props
}: React.ComponentProps<typeof SidebarMenuButton> & {
  name: string;
  picture?: string | null;
  role: string;
}) {
  return (
    <SidebarMenuButton
      size="lg"
      {...props}
      className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground aria-expanded:bg-sidebar-accent data-popup-open:bg-sidebar-accent group-data-[collapsible=icon]:justify-center"
    >
      <Avatar name={name} picture={picture} small />
      <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <strong className="truncate font-medium">{name}</strong>
        <span className="truncate text-xs text-muted-foreground">{role}</span>
      </div>
      <ChevronsUpDownIcon
        className="ml-auto size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
        aria-hidden="true"
      />
    </SidebarMenuButton>
  );
}

function AppearanceMenu({
  preference,
  onThemeChange,
}: {
  preference: IThemePreference;
  onThemeChange: (preference: IThemePreference) => void;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <SunMoonIcon className="size-4" />
        Appearance
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-40">
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={value => onThemeChange(parseThemePreference(value))}
        >
          {THEME_OPTIONS.map(option => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.icon}
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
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
  if (!push.supported) {
    return (
      <DropdownMenuItem disabled>
        {push.needsIosInstall
          ? "Add to Home Screen to enable"
          : "Not supported here"}
      </DropdownMenuItem>
    );
  }
  if (push.permission === "denied") {
    return <DropdownMenuItem disabled>Blocked in browser</DropdownMenuItem>;
  }
  if (!push.configured) {
    return <DropdownMenuItem disabled>Not configured</DropdownMenuItem>;
  }
  if (!push.subscribed) {
    return (
      <DropdownMenuItem onClick={() => onAction("notifications:enable")}>
        <BellIcon className="size-4" />
        Enable notifications
      </DropdownMenuItem>
    );
  }
  return (
    <>
      <DropdownMenuItem onClick={() => onAction("notifications:test")}>
        <BellRingIcon className="size-4" />
        Send test notification
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onAction("notifications:disable")}>
        <BellOffIcon className="size-4" />
        Turn off notifications
      </DropdownMenuItem>
    </>
  );
}

function NotificationsMenu({
  push,
  onAction,
}: {
  push: IPushControls;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <BellIcon className="size-4" />
        Notifications
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-48">
        <NotificationItems push={push} onAction={onAction} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function ProfileVersionLabel() {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel
        className="shell-profile-version"
        aria-label={`Loaded version ${SHELL_BUILD_ID}`}
      >
        <span>Version</span>
        <code title={SHELL_BUILD_ID}>{SHELL_BUILD_LABEL}</code>
      </DropdownMenuLabel>
    </DropdownMenuGroup>
  );
}

function ProfileMenuContent({
  preference,
  push,
  isPrincipal,
  onThemeChange,
  onAction,
}: {
  preference: IThemePreference;
  push: IPushControls;
  isPrincipal: boolean;
  onThemeChange: (preference: IThemePreference) => void;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuContent
      className="shell-profile-menu"
      side="top"
      align="start"
      sideOffset={8}
    >
      <AppearanceMenu preference={preference} onThemeChange={onThemeChange} />
      <NotificationsMenu push={push} onAction={onAction} />
      <DropdownMenuSeparator />
      {isPrincipal ? (
        <>
          <DropdownMenuItem onClick={() => onAction("setup")}>
            <SparklesIcon className="size-4" />
            Workspace setup
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      ) : null}
      <DropdownMenuItem onClick={() => onAction("sessions")}>
        <MonitorIcon className="size-4" />
        Devices &amp; sessions
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => onAction("signout")}>
        <LogOutIcon className="size-4" />
        Sign out
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <ProfileVersionLabel />
    </DropdownMenuContent>
  );
}

const profileActionHandler =
  (input: {
    push: IPushControls;
    restoreSetup: () => Promise<void>;
    onSessions: () => void;
    onSignOut: () => Promise<void>;
  }) =>
  (value: string) => {
    if (value === "notifications:enable") void input.push.enable();
    if (value === "notifications:disable") void input.push.disable();
    if (value === "notifications:test") input.push.test();
    if (value === "setup") void input.restoreSetup();
    if (value === "sessions") input.onSessions();
    if (value === "signout") void input.onSignOut();
  };

type IProfileMenuProps = {
  me: NonNullable<ShellState["me"]>;
  role: string;
  isPrincipal: boolean;
  push: IPushControls;
  onSignOut: () => Promise<void>;
  onSessions: () => void;
};

function ProfileMenu({
  me,
  role,
  isPrincipal,
  push,
  onSignOut,
  onSessions,
}: IProfileMenuProps) {
  const keyboard = useSidebarKeyboardContext();
  const { preference, setPreference } = useShellTheme();
  const { restore } = useWorkspaceSetup();
  const onAction = profileActionHandler({
    push,
    restoreSetup: restore,
    onSessions,
    onSignOut,
  });
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <ProfileTrigger
                name={me.user.name}
                picture={me.user.picture}
                role={role}
                {...keyboard.rowProps(sidebarRowKeys.profile, "profile")}
                aria-label={`Profile: ${me.user.name}`}
              />
            }
          />
          <ProfileMenuContent
            preference={preference}
            push={push}
            isPrincipal={isPrincipal}
            onThemeChange={setPreference}
            onAction={onAction}
          />
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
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
  React.useEffect(() => onSessionsDialog(() => setSessionsOpen(true)), []);
  const push = usePushNotifications(
    transport,
    onError,
    state.activeAccountId ?? state.home?.workspace.id ?? "",
  );
  const me = state.me;
  if (!me) return null;
  const role = isPrincipal ? "Principal" : "Member";
  const openSessions = () => {
    if (isMobile) setOpenMobile(false);
    setSessionsOpen(true);
  };
  return (
    <>
      <ProfileMenu
        me={me}
        role={role}
        isPrincipal={isPrincipal}
        push={push}
        onSignOut={onSignOut}
        onSessions={openSessions}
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

function SidebarAccountHeader({
  state,
  api,
  isPrincipal,
}: {
  state: ShellState;
  api: ShellApi;
  isPrincipal: boolean;
}) {
  const { me, home } = state;
  if (!me || !home) return null;
  return (
    <SidebarHeader className="shell-sidebar-header gap-0 p-0">
      <AccountSwitcher
        accounts={me.workspaces}
        currentAccountId={home.workspace.id}
        currentAccountName={home.workspace.name}
        currentAccountImageUrl={home.workspace.imageUrl}
        currentAccountRole={home.role}
        isPrincipal={isPrincipal}
        onSelect={accountId => api.selectAccount(accountId)}
        onSettings={() => api.openAccountSettings()}
        onNewAccount={() => api.openNewAccount()}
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
    <SidebarGroup className="shell-sidebar-projects-group gap-0 p-0 group-data-[collapsible=icon]:hidden">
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
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  const principal = capabilitiesForAccount(state.me, state.home).principal;
  return (
    <SidebarContent className="shell-sidebar-content">
      <SidebarNav
        state={state}
        api={api}
        inboxCount={unreadInboxCount(state.home)}
      />
      {principal ? (
        <SidebarProjects state={state} api={api} transport={transport} />
      ) : null}
      <SharedWithYou
        accounts={state.me?.workspaces ?? []}
        activeHome={state.home}
        activeThreadId={state.activeThreadId}
        transport={transport}
        onOpenThread={(workspaceId, threadId) =>
          api.openSharedThread(workspaceId, threadId)
        }
      />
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
  const { me, home } = state;
  if (!me || !home) return null;
  const capabilities = capabilitiesForAccount(me, home);
  const isPrincipal = capabilities.principal;
  const routeKey = sidebarRouteRowKey(state);
  return (
    <SidebarRoot collapsible="icon" className="shell-sidebar-root">
      <SidebarKeyboardProvider routeKey={routeKey}>
        <SidebarAccountHeader
          state={state}
          api={api}
          isPrincipal={isPrincipal}
        />
        <SidebarMainContent state={state} api={api} transport={transport} />
        <SidebarFooterRoot className="shell-sidebar-footer gap-0 p-0">
          {!isPrincipal ? (
            <p
              className="shell-access-note group-data-[collapsible=icon]:hidden"
              role="note"
            >
              Member access — CoS, Library, invites, and resource linking are
              unavailable in this account.
            </p>
          ) : null}
          <WorkspaceSetupCard />
          <SidebarProfileFooter
            state={state}
            isPrincipal={isPrincipal}
            transport={transport}
            onSignOut={onSignOut}
            onError={message => api.setError(message)}
          />
        </SidebarFooterRoot>
        <SidebarResizeHandle state={state} api={api} />
      </SidebarKeyboardProvider>
    </SidebarRoot>
  );
}
