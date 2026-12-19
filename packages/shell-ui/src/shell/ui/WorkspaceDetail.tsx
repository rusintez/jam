import * as React from "react";
import { Button } from "@/components/ui/button";
import type { ISandboxSummary } from "@uikit/shell-api/contracts";
import {
  ActivityIcon,
  ArrowLeftIcon,
  FolderIcon,
  MonitorIcon,
} from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { WorkspaceActionsMenu } from "./WorkspaceActionsMenu";
import { WorkspaceDesktopPanel } from "./WorkspaceDesktopPanel";
import { WorkspaceFilesPanel } from "./WorkspaceFilesPanel";
import { WorkspaceMetrics } from "./WorkspaceMetrics";
import { WorkspaceServicesPanel } from "./WorkspaceServicesPanel";
import { useWorkspaceDetail } from "./useWorkspaceDetail";

type WorkspaceTab = "desktop" | "files" | "stats";

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "desktop", label: "Desktop", icon: <MonitorIcon size={14} /> },
  { id: "files", label: "Files", icon: <FolderIcon size={14} /> },
  { id: "stats", label: "Stats", icon: <ActivityIcon size={14} /> },
];

function DetailHeader({
  sandbox,
  onBack,
  onDesktop,
  onRename,
  onDelete,
}: {
  sandbox: ISandboxSummary;
  onBack: () => void;
  onDesktop: () => void;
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
        onDesktop={onDesktop}
        onRename={onRename}
        onDelete={onDelete}
      />
    </header>
  );
}

function DetailTabs({
  active,
  onChange,
}: {
  active: WorkspaceTab;
  onChange: (tab: WorkspaceTab) => void;
}) {
  return (
    <div
      className="shell-workspace-tabs"
      role="tablist"
      aria-label="Workspace views"
    >
      {TABS.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className="shell-workspace-tab"
          data-active={active === tab.id}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function DetailTabPanel({
  tab,
  workspaceId,
  sandbox,
  transport,
  detail,
}: {
  tab: WorkspaceTab;
  workspaceId: string;
  sandbox: ISandboxSummary;
  transport: IShellTransport;
  detail: ReturnType<typeof useWorkspaceDetail>;
}) {
  if (tab === "files") {
    return (
      <WorkspaceFilesPanel
        files={detail.files}
        loading={detail.loadingFiles}
        onRefresh={detail.refreshFiles}
      />
    );
  }
  if (tab === "stats") {
    return (
      <div className="shell-workspace-stats">
        <WorkspaceMetrics runtime={detail.runtime} status={sandbox.status} />
        <WorkspaceServicesPanel services={detail.runtime?.services ?? []} />
      </div>
    );
  }
  return (
    <WorkspaceDesktopPanel
      transport={transport}
      workspaceId={workspaceId}
      sandboxId={sandbox.id}
    />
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
  const [tab, setTab] = React.useState<WorkspaceTab>("desktop");
  return (
    <div className="shell-workspace-detail">
      <DetailHeader
        sandbox={sandbox}
        onBack={onBack}
        onDesktop={() => setTab("desktop")}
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
      <DetailTabs active={tab} onChange={setTab} />
      <div className="shell-workspace-tab-panel" role="tabpanel">
        <DetailTabPanel
          tab={tab}
          workspaceId={workspaceId}
          sandbox={sandbox}
          transport={transport}
          detail={detail}
        />
      </div>
    </div>
  );
}
