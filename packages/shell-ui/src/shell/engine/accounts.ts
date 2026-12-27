import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";

export const resolveAccount = (
  accounts: readonly IWorkspaceSummary[],
  requestedId?: string | null,
) => {
  if (!accounts.length) return null;
  if (requestedId) {
    const requested = accounts.find(account => account.id === requestedId);
    if (requested) return requested;
  }
  return (
    accounts.find(account => account.role === "principal") ??
    accounts[0] ??
    null
  );
};

export const shouldResetAccount = (
  currentAccountId: string | null,
  nextAccountId: string | null,
) => currentAccountId !== nextAccountId;

export const principalAccounts = (
  accounts: readonly IWorkspaceSummary[],
): IWorkspaceSummary[] =>
  accounts.filter(account => account.role === "principal");

export const memberAccounts = (
  accounts: readonly IWorkspaceSummary[],
): IWorkspaceSummary[] => accounts.filter(account => account.role === "member");

export const accountSwitcherModel = (
  accounts: readonly IWorkspaceSummary[],
  isPrincipal: boolean,
) => {
  const switchable = principalAccounts(accounts);
  return {
    accounts: switchable,
    showList: switchable.length > 0,
    showNote: switchable.length === 0,
    showManage: isPrincipal,
  };
};
