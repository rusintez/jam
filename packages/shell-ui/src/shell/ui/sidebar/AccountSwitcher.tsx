import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";
import {
  Building2Icon,
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";

const ACTION_NEW = "__new_account";
const ACTION_SETTINGS = "__account_settings";

function AccountIcon({ imageUrl }: { imageUrl?: string | null }) {
  return imageUrl ? (
    <img
      className="shell-account-image"
      src={imageUrl}
      alt=""
      aria-hidden="true"
    />
  ) : (
    <Building2Icon size={15} aria-hidden="true" />
  );
}

function AccountTrigger({
  currentAccountName,
  currentAccountImageUrl,
  ...props
}: React.ComponentProps<typeof Button> & {
  currentAccountName: string;
  currentAccountImageUrl?: string | null;
}) {
  return (
    <Button
      variant="ghost"
      {...props}
      className="h-auto w-full justify-start gap-2 border-0 px-2 py-1.5 font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground aria-expanded:bg-background aria-expanded:font-semibold aria-expanded:text-foreground aria-expanded:shadow-sm data-popup-open:bg-background data-popup-open:font-semibold data-popup-open:text-foreground data-popup-open:shadow-sm"
    >
      <AccountIcon imageUrl={currentAccountImageUrl} />
      <span className="min-w-0 flex-1 truncate text-left font-medium">
        {currentAccountName || "Account"}
      </span>
      <ChevronDownIcon
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Button>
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
      <DropdownMenuLabel>Accounts</DropdownMenuLabel>
      {accounts.map(account => (
        <DropdownMenuItem key={account.id} onClick={() => onAction(account.id)}>
          <AccountIcon imageUrl={account.imageUrl} />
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
        <DropdownMenuLabel>Manage</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onAction(ACTION_NEW)}>
          <PlusIcon className="size-4" />
          New account
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction(ACTION_SETTINGS)}>
          <SettingsIcon className="size-4" />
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
  onAction,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  isPrincipal: boolean;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuContent className="w-60" align="start" sideOffset={6}>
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

export function AccountSwitcher({
  accounts,
  currentAccountId,
  currentAccountName,
  currentAccountImageUrl,
  isPrincipal,
  onSelect,
  onSettings,
  onNewAccount,
}: {
  accounts: readonly IWorkspaceSummary[];
  currentAccountId: string | null;
  currentAccountName: string;
  currentAccountImageUrl?: string | null;
  isPrincipal: boolean;
  onSelect: (accountId: string) => void;
  onSettings: () => void;
  onNewAccount: () => void;
}) {
  const onAction = (value: string) => {
    if (value === ACTION_NEW) return onNewAccount();
    if (value === ACTION_SETTINGS) return onSettings();
    onSelect(value);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <AccountTrigger
            currentAccountName={currentAccountName}
            currentAccountImageUrl={currentAccountImageUrl}
          />
        }
      />
      <AccountMenuContent
        accounts={accounts}
        currentAccountId={currentAccountId}
        isPrincipal={isPrincipal}
        onAction={onAction}
      />
    </DropdownMenu>
  );
}
