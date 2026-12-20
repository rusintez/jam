import * as React from "react";
import { useLocation } from "react-router-dom";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IMeResponse,
  IWorkspaceHome,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { AccountImageSection } from "./AccountImageSection";
import { WorkspaceStyleGuideSection } from "./WorkspaceStyleGuideSection";
import { LegacySetupAnswers } from "./LegacySetupAnswers";
import {
  AccountApprovalSection,
  AccountDangerSection,
  AccountModelSection,
  AccountOverview,
  AccountRenameSection,
  AccountTeamSection,
} from "./AccountSettingsSections";
import {
  useAccountApprovalPolicy,
  useAccountModel,
  useAccountRename,
  useAccountTeam,
} from "./useAccountSettings";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function SettingsNotAllowed() {
  return (
    <div className="shell-settings-page">
      <div className="shell-settings-view">
        <header className="shell-page-header">
          <div>
            <p className="shell-eyebrow">Principal only</p>
            <h1>Settings</h1>
            <span>Only the account principal can manage settings.</span>
          </div>
        </header>
      </div>
    </div>
  );
}

const useDeleteAccount = (
  accountId: string,
  api: ShellApi,
  transport: IShellTransport,
) =>
  React.useCallback(async (): Promise<string | null> => {
    if (!accountId || !transport.deleteWorkspace) {
      return "Deleting accounts is unavailable";
    }
    try {
      await transport.deleteWorkspace(accountId);
      const nextMe = await transport.getMe();
      api.removeAccount(accountId);
      api.setMe(nextMe);
      const next =
        nextMe.workspaces.find(account => account.role === "principal") ??
        nextMe.workspaces[0];
      if (next) api.selectAccount(next.id);
      return null;
    } catch (error) {
      return errorText(error, "Could not delete account");
    }
  }, [api, transport, accountId]);

function SettingsHeader() {
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Principal only</p>
        <h1>Settings</h1>
        <span>
          Manage this account, review the team, and control its lifecycle.
        </span>
      </div>
    </header>
  );
}

function SettingsDanger({
  canDelete,
  home,
  api,
  transport,
}: {
  canDelete: boolean;
  home: IWorkspaceHome;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const deleteCurrent = useDeleteAccount(home.workspace.id, api, transport);
  return (
    <>
      <AccountDangerSection
        disabled={!canDelete}
        onDelete={() => setDeleteOpen(true)}
      />
      {deleteOpen ? (
        <DeleteAccountDialog
          name={home.workspace.name}
          onClose={() => setDeleteOpen(false)}
          onConfirm={deleteCurrent}
        />
      ) : null}
    </>
  );
}

function SettingsApproval({
  account,
  transport,
  api,
}: {
  account: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  const approval = useAccountApprovalPolicy(
    account,
    transport,
    api.updateAccount,
  );
  return <AccountApprovalSection form={approval} />;
}

function SettingsModel({
  account,
  transport,
  api,
}: {
  account: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  const model = useAccountModel(account, transport, api.updateAccount);
  return <AccountModelSection form={model} />;
}

function SettingsPolicies({
  account,
  transport,
  api,
}: {
  account: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  return (
    <>
      <SettingsApproval account={account} transport={transport} api={api} />
      <SettingsModel account={account} transport={transport} api={api} />
    </>
  );
}

const useInviteRevoke = (transport: IShellTransport, api: ShellApi) => {
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [revokeError, setRevokeError] = React.useState("");
  const revoke = async (inviteId: string) => {
    if (!transport.revokeInvite || revokingId) return;
    setRevokingId(inviteId);
    setRevokeError("");
    try {
      await transport.revokeInvite(inviteId);
      api.applyAccountEvent({ type: "invite.revoked", inviteId });
    } catch (error) {
      setRevokeError(errorText(error, "Could not revoke invite"));
    } finally {
      setRevokingId(null);
    }
  };
  return { revokingId, revokeError, revoke: (id: string) => void revoke(id) };
};

function SettingsTeam({
  team,
  loading,
  error,
  transport,
  api,
}: {
  team: IWorkspaceTeam | null;
  loading: boolean;
  error: string;
  transport: IShellTransport;
  api: ShellApi;
}) {
  const revoke = useInviteRevoke(transport, api);
  return (
    <AccountTeamSection
      team={team}
      loading={loading}
      error={error}
      onRevokeInvite={revoke.revoke}
      revokingId={revoke.revokingId}
      revokeError={revoke.revokeError}
    />
  );
}

function SettingsIntro({
  home,
  team,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
}) {
  return (
    <>
      <SettingsHeader />
      <AccountOverview home={home} team={team} />
    </>
  );
}

function SettingsGuide({
  account,
  transport,
  focus,
}: {
  account: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  focus: "url" | "edit" | null;
}) {
  return (
    <WorkspaceStyleGuideSection
      workspaceName={account.name}
      workspaceId={account.id}
      transport={transport}
      focus={focus}
    />
  );
}

function SettingsIdentity({
  account,
  transport,
  api,
  guideFocus,
}: {
  account: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
  guideFocus: "url" | "edit" | null;
}) {
  const rename = useAccountRename(account, transport, api.updateAccount);
  return (
    <>
      <AccountImageSection
        account={account}
        transport={transport}
        onUpdated={api.updateAccount}
      />
      <AccountRenameSection form={rename} />
      <SettingsGuide
        account={account}
        transport={transport}
        focus={guideFocus}
      />
      <LegacySetupAnswers workspaceId={account.id} transport={transport} />
    </>
  );
}

function SettingsContent({
  me,
  home,
  api,
  transport,
  teamRevision,
  guideFocus,
}: {
  me: IMeResponse;
  home: IWorkspaceHome;
  api: ShellApi;
  transport: IShellTransport;
  teamRevision: number;
  guideFocus: "url" | "edit" | null;
}) {
  const account = home.workspace;
  const team = useAccountTeam(transport, account.id, teamRevision);
  return (
    <div className="shell-settings-page">
      <div className="shell-settings-view">
        <SettingsIntro home={home} team={team.team} />
        <SettingsIdentity
          account={account}
          transport={transport}
          api={api}
          guideFocus={guideFocus}
        />
        <SettingsPolicies account={account} transport={transport} api={api} />
        <SettingsTeam
          team={team.team}
          loading={team.loading}
          error={team.error}
          transport={transport}
          api={api}
        />
        <SettingsDanger
          canDelete={me.workspaces.length > 1}
          home={home}
          api={api}
          transport={transport}
        />
      </div>
    </div>
  );
}

export function AccountSettingsView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const location = useLocation();
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  if (!me.isPrincipal || home.role !== "principal") {
    return <SettingsNotAllowed />;
  }
  const params = new URLSearchParams(location.search);
  const guideFocus =
    params.get("section") === "company-guide"
      ? params.get("focus") === "edit"
        ? "edit"
        : "url"
      : null;
  return (
    <SettingsContent
      me={me}
      home={home}
      api={api}
      transport={transport}
      teamRevision={state.teamRevision}
      guideFocus={guideFocus}
    />
  );
}
