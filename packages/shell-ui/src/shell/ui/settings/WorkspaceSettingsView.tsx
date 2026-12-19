import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IMeResponse,
  IWorkspaceHome,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { DeleteWorkspaceDialog } from "./DeleteWorkspaceDialog";
import { WorkspaceImageSection } from "./WorkspaceImageSection";
import {
  WorkspaceApprovalSection,
  WorkspaceDangerSection,
  WorkspaceModelSection,
  WorkspaceOverview,
  WorkspaceRenameSection,
  WorkspaceTeamSection,
} from "./WorkspaceSettingsSections";
import {
  useWorkspaceApprovalPolicy,
  useWorkspaceModel,
  useWorkspaceRename,
  useWorkspaceTeam,
} from "./useWorkspaceSettings";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function SettingsNotAllowed() {
  return (
    <div className="shell-settings-view">
      <header className="shell-page-header">
        <div>
          <p className="shell-eyebrow">Principal only</p>
          <h1>Workspace settings</h1>
          <span>
            Only the workspace principal can manage workspace settings.
          </span>
        </div>
      </header>
    </div>
  );
}

const useDeleteWorkspace = (
  workspaceId: string,
  api: ShellApi,
  transport: IShellTransport,
) =>
  React.useCallback(async (): Promise<string | null> => {
    if (!workspaceId || !transport.deleteWorkspace) {
      return "Deleting workspaces is unavailable";
    }
    try {
      await transport.deleteWorkspace(workspaceId);
      const nextMe = await transport.getMe();
      api.removeWorkspace(workspaceId);
      api.setMe(nextMe);
      const next =
        nextMe.workspaces.find(workspace => workspace.role === "principal") ??
        nextMe.workspaces[0];
      if (next) api.selectWorkspace(next.id);
      return null;
    } catch (error) {
      return errorText(error, "Could not delete workspace");
    }
  }, [api, transport, workspaceId]);

function SettingsHeader() {
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Principal only</p>
        <h1>Workspace settings</h1>
        <span>
          Manage this workspace, review the team, and control its lifecycle.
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
  const deleteCurrent = useDeleteWorkspace(home.workspace.id, api, transport);
  return (
    <>
      <WorkspaceDangerSection
        disabled={!canDelete}
        onDelete={() => setDeleteOpen(true)}
      />
      {deleteOpen ? (
        <DeleteWorkspaceDialog
          name={home.workspace.name}
          onClose={() => setDeleteOpen(false)}
          onConfirm={deleteCurrent}
        />
      ) : null}
    </>
  );
}

function SettingsApproval({
  workspace,
  transport,
  api,
}: {
  workspace: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  const approval = useWorkspaceApprovalPolicy(
    workspace,
    transport,
    api.updateWorkspace,
  );
  return <WorkspaceApprovalSection form={approval} />;
}

function SettingsModel({
  workspace,
  transport,
  api,
}: {
  workspace: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  const model = useWorkspaceModel(workspace, transport, api.updateWorkspace);
  return <WorkspaceModelSection form={model} />;
}

function SettingsPolicies({
  workspace,
  transport,
  api,
}: {
  workspace: IWorkspaceHome["workspace"];
  transport: IShellTransport;
  api: ShellApi;
}) {
  return (
    <>
      <SettingsApproval workspace={workspace} transport={transport} api={api} />
      <SettingsModel workspace={workspace} transport={transport} api={api} />
    </>
  );
}

function SettingsIntro({
  me,
  home,
  team,
}: {
  me: IMeResponse;
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
}) {
  return (
    <>
      <SettingsHeader />
      <WorkspaceOverview
        home={home}
        team={team}
        seatLimit={me.account.seatLimit}
      />
    </>
  );
}

function SettingsContent({
  me,
  home,
  api,
  transport,
  teamRevision,
}: {
  me: IMeResponse;
  home: IWorkspaceHome;
  api: ShellApi;
  transport: IShellTransport;
  teamRevision: number;
}) {
  const team = useWorkspaceTeam(transport, home.workspace.id, teamRevision);
  const rename = useWorkspaceRename(
    home.workspace,
    transport,
    api.updateWorkspace,
  );
  return (
    <div className="shell-settings-view">
      <SettingsIntro me={me} home={home} team={team.team} />
      <WorkspaceImageSection
        workspace={home.workspace}
        transport={transport}
        onUpdated={api.updateWorkspace}
      />
      <WorkspaceRenameSection form={rename} />
      <SettingsPolicies
        workspace={home.workspace}
        transport={transport}
        api={api}
      />
      <WorkspaceTeamSection
        team={team.team}
        loading={team.loading}
        error={team.error}
      />
      <SettingsDanger
        canDelete={me.workspaces.length > 1}
        home={home}
        api={api}
        transport={transport}
      />
    </div>
  );
}

export function WorkspaceSettingsView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  if (!me.isPrincipal || home.role !== "principal") {
    return <SettingsNotAllowed />;
  }
  return (
    <SettingsContent
      me={me}
      home={home}
      api={api}
      transport={transport}
      teamRevision={state.teamRevision}
    />
  );
}
