import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import type { ISandboxSummary } from "@uikit/shell-api/contracts";
import { ArrowLeftIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { WorkspaceActionsMenu } from "./WorkspaceActionsMenu";
import { WorkspaceDesktopPanel } from "./WorkspaceDesktopPanel";
import { WorkspaceFilesPanel } from "./WorkspaceFilesPanel";
import { WorkspaceMetrics } from "./WorkspaceMetrics";
import { WorkspaceServicesPanel } from "./WorkspaceServicesPanel";
import { useWorkspaceDetail } from "./useWorkspaceDetail";

const scrollDesktop = () =>
  document
    .getElementById("workspace-desktop")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });

function DetailHeader({
  sandbox,
  onBack,
  onRename,
  onDelete,
}: {
  sandbox: ISandboxSummary;
  onBack: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <header className="shell-workspace-detail-head">
      <Button onClick={onBack}>
        <ArrowLeftIcon size={14} aria-hidden="true" />
        Library
      </Button>
      <div className="shell-workspace-detail-title">
        <p className="shell-eyebrow">Workspace</p>
        <h1>{sandbox.name}</h1>
      </div>
      <WorkspaceActionsMenu
        name={sandbox.name}
        onDesktop={scrollDesktop}
        onRename={onRename}
        onDelete={onDelete}
      />
    </header>
  );
}

function DetailColumns({
  workspaceId,
  sandbox,
  transport,
  detail,
}: {
  workspaceId: string;
  sandbox: ISandboxSummary;
  transport: IShellTransport;
  detail: ReturnType<typeof useWorkspaceDetail>;
}) {
  return (
    <div className="shell-workspace-detail-columns">
      <WorkspaceFilesPanel
        files={detail.files}
        loading={detail.loadingFiles}
        onRefresh={detail.refreshFiles}
      />
      <div className="shell-workspace-detail-side">
        <div id="workspace-desktop">
          <WorkspaceDesktopPanel
            transport={transport}
            workspaceId={workspaceId}
            sandboxId={sandbox.id}
          />
        </div>
        <WorkspaceServicesPanel services={detail.runtime?.services ?? []} />
      </div>
    </div>
  );
}

export function WorkspaceDetail({
  workspaceId,
  sandbox,
  transport,
  onBack,
  onRename,
  onDelete,
}: {
  workspaceId: string;
  sandbox: ISandboxSummary;
  transport: IShellTransport;
  onBack: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const detail = useWorkspaceDetail(transport, workspaceId, sandbox.id);
  return (
    <div className="shell-workspace-detail">
      <DetailHeader
        sandbox={sandbox}
        onBack={onBack}
        onRename={onRename}
        onDelete={onDelete}
      />
      {detail.error ? (
        <p
          className="shell-form-error shell-workspace-detail-error"
          role="alert"
        >
          {detail.error}
        </p>
      ) : null}
      <WorkspaceMetrics runtime={detail.runtime} status={sandbox.status} />
      <DetailColumns
        workspaceId={workspaceId}
        sandbox={sandbox}
        transport={transport}
        detail={detail}
      />
    </div>
  );
}
