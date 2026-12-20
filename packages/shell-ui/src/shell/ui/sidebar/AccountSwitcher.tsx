import * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type {
  IAccountMemberRole,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import {
  Building2Icon,
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";
import { sidebarRowKeys, useSidebarKeyboardContext } from "./SidebarKeyboard";

const ACTION_NEW = "__new_account";
const ACTION_SETTINGS = "__account_settings";

function AccountLogo({ imageUrl }: { imageUrl?: string | null }) {
  if (imageUrl) {
    return (
      <img
        className="size-full object-cover"
        src={imageUrl}
        alt=""
        aria-hidden="true"
      />
    );
  }
  return <Building2Icon aria-hidden="true" />;
}

function AccountLogoBox({
  imageUrl,
  size = "lg",
}: {
  imageUrl?: string | null;
  size?: "lg" | "sm";
}) {
  const box =
    size === "lg"
      ? imageUrl
        ? "aspect-square size-8 rounded-lg border border-sidebar-border"
        : "aspect-square size-8 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
      : "size-6 rounded-md border";
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden ${box} [&_svg]:size-4`}
    >
      <AccountLogo imageUrl={imageUrl} />
    </div>
  );
}

function AccountList({
  accounts,
  currentAccountId,
  onAction,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="text-xs text-muted-foreground">
        Accounts
      </DropdownMenuLabel>
      {accounts.map(account => (
        <DropdownMenuItem
          key={account.id}
          className="gap-2 p-2"
          onClick={() => onAction(account.id)}
        >
          <AccountLogoBox size="sm" imageUrl={account.imageUrl} />
          <span className="min-w-0 flex-1 truncate font-medium">
            {account.name}
          </span>
          {account.id === currentAccountId ? (
            <CheckIcon className="ml-auto size-4" aria-hidden="true" />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

function AccountMenuActions({
  onAction,
}: {
  onAction: (value: string) => void;
}) {
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Manage
        </DropdownMenuLabel>
        <DropdownMenuItem
          className="gap-2 p-2"
          onClick={() => onAction(ACTION_NEW)}
        >
          <div className="flex size-6 items-center justify-center rounded-md border bg-transparent">
            <PlusIcon className="size-4" />
          </div>
          <span className="font-medium text-muted-foreground">New account</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="gap-2 p-2"
          onClick={() => onAction(ACTION_SETTINGS)}
        >
          <div className="flex size-6 items-center justify-center rounded-md border bg-transparent">
            <SettingsIcon className="size-4" />
          </div>
          Settings
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}

function AccountMenuContent({
  accounts,
  currentAccountId,
  isPrincipal,
  isMobile,
  onAction,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  isPrincipal: boolean;
  isMobile: boolean;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuContent
      className="w-60"
      align="start"
      side={isMobile ? "bottom" : "right"}
      sideOffset={4}
    >
      <AccountList
        accounts={accounts}
        currentAccountId={currentAccountId}
        onAction={onAction}
      />
      {isPrincipal ? (
        <AccountMenuActions onAction={onAction} />
      ) : (
        <>
          <DropdownMenuSeparator />
          <p className="px-1.5 py-1 text-xs leading-relaxed text-muted-foreground">
            You only see accounts with threads shared with you.
          </p>
        </>
      )}
    </DropdownMenuContent>
  );
}

function AccountTriggerBody({
  currentAccountName,
  currentAccountImageUrl,
  currentAccountRole,
}: {
  currentAccountName: string;
  currentAccountImageUrl?: string | null;
  currentAccountRole: IAccountMemberRole;
}) {
  return (
    <>
      <AccountLogoBox imageUrl={currentAccountImageUrl} />
      <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <span className="truncate font-medium">
          {currentAccountName || "Account"}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {currentAccountRole === "principal" ? "Principal" : "Member"}
        </span>
      </div>
      <ChevronsUpDownIcon
        className="ml-auto group-data-[collapsible=icon]:hidden"
        aria-hidden="true"
      />
    </>
  );
}

function AccountMenu({
  accounts,
  currentAccountId,
  currentAccountName,
  currentAccountImageUrl,
  currentAccountRole,
  isPrincipal,
  isMobile,
  onAction,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  currentAccountName: string;
  currentAccountImageUrl?: string | null;
  currentAccountRole: IAccountMemberRole;
  isPrincipal: boolean;
  isMobile: boolean;
  onAction: (value: string) => void;
}) {
  const keyboard = useSidebarKeyboardContext();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size="lg"
            className="aria-expanded:bg-background aria-expanded:font-semibold aria-expanded:text-foreground aria-expanded:shadow-sm data-open:bg-background data-open:font-semibold data-open:text-foreground data-open:shadow-sm data-popup-open:bg-background data-popup-open:font-semibold data-popup-open:text-foreground data-popup-open:shadow-sm group-data-[collapsible=icon]:justify-center"
            {...keyboard.rowProps(sidebarRowKeys.account, "account")}
            aria-label={`Switch account: ${currentAccountName || "Account"}`}
          />
        }
      >
        <AccountTriggerBody
          currentAccountName={currentAccountName}
          currentAccountImageUrl={currentAccountImageUrl}
          currentAccountRole={currentAccountRole}
        />
      </DropdownMenuTrigger>
      <AccountMenuContent
        accounts={accounts}
        currentAccountId={currentAccountId}
        isPrincipal={isPrincipal}
        isMobile={isMobile}
        onAction={onAction}
      />
    </DropdownMenu>
  );
}

export function AccountSwitcher({
  accounts,
  currentAccountId,
  currentAccountName,
  currentAccountImageUrl,
  currentAccountRole,
  isPrincipal,
  onSelect,
  onSettings,
  onNewAccount,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  currentAccountName: string;
  currentAccountImageUrl?: string | null;
  currentAccountRole: IAccountMemberRole;
  isPrincipal: boolean;
  onSelect: (accountId: string) => void;
  onSettings: () => void;
  onNewAccount: () => void;
}) {
  const { isMobile } = useSidebar();
  const onAction = (value: string) => {
    if (value === ACTION_NEW) return onNewAccount();
    if (value === ACTION_SETTINGS) return onSettings();
    onSelect(value);
  };
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <AccountMenu
          accounts={accounts}
          currentAccountId={currentAccountId}
          currentAccountName={currentAccountName}
          currentAccountImageUrl={currentAccountImageUrl}
          currentAccountRole={currentAccountRole}
          isPrincipal={isPrincipal}
          isMobile={isMobile}
          onAction={onAction}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
