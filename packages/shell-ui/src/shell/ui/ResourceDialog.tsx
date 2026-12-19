import * as React from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import type {
  IResource,
  IResourceDetail,
  IThreadSummary,
  IWorkspaceEvent,
} from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import {
  ResourceDeleteSection,
  ResourceEditSection,
  ResourceThreadsSection,
  resourceErrorText,
} from "./resource-dialog-parts";

function ResourceHeader({
  resource,
  onClose,
}: {
  resource: IResource;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          {resource.name}
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {resource.kind.replaceAll("_", " ")} resource in this workspace
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close resource" onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

const useResourceDetail = (
  workspaceId: string,
  resourceId: string,
  transport: IShellTransport,
) => {
  const [detail, setDetail] = React.useState<IResourceDetail | null>(null);
  const [error, setError] = React.useState("");
  const fetchDetail = transport.getResourceDetail;
  React.useEffect(() => {
    if (!fetchDetail) return;
    let alive = true;
    void fetchDetail(workspaceId, resourceId)
      .then(next => {
        if (alive) setDetail(next);
      })
      .catch(cause => {
        if (alive) {
          setError(resourceErrorText(cause, "Could not load resource"));
        }
      });
    return () => {
      alive = false;
    };
  }, [fetchDetail, resourceId, workspaceId]);
  return {
    detail,
    error: fetchDetail ? error : "Resource details are unavailable",
  };
};

function ResourceDialogSections({
  resource,
  workspaceId,
  threads,
  transport,
  onEvent,
  onClose,
  detail,
}: {
  resource: IResource;
  workspaceId: string;
  threads: readonly IThreadSummary[];
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  onClose: () => void;
  detail: IResourceDetail;
}) {
  return (
    <>
      <ResourceEditSection
        resource={resource}
        detail={detail}
        workspaceId={workspaceId}
        transport={transport}
        onEvent={onEvent}
      />
      <ResourceThreadsSection
        resource={resource}
        detail={detail}
        threads={threads}
        transport={transport}
      />
      <ResourceDeleteSection
        resource={resource}
        workspaceId={workspaceId}
        transport={transport}
        onEvent={onEvent}
        onClose={onClose}
      />
    </>
  );
}

function ResourceDialogContent({
  resource,
  workspaceId,
  threads,
  transport,
  onEvent,
  onClose,
  detail,
  error,
}: {
  resource: IResource;
  workspaceId: string;
  threads: readonly IThreadSummary[];
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  onClose: () => void;
  detail: IResourceDetail | null;
  error: string;
}) {
  return (
    <DialogContent className="shell-dialog shell-resource-dialog">
      <ResourceHeader resource={resource} onClose={onClose} />
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {!detail && !error ? (
        <p className="shell-settings-note">Loading resource…</p>
      ) : null}
      {detail ? (
        <ResourceDialogSections
          resource={resource}
          workspaceId={workspaceId}
          threads={threads}
          transport={transport}
          onEvent={onEvent}
          onClose={onClose}
          detail={detail}
        />
      ) : null}
    </DialogContent>
  );
}

export function ResourceDialog({
  resource,
  workspaceId,
  threads,
  transport,
  onEvent,
  onClose,
}: {
  resource: IResource;
  workspaceId: string;
  threads: readonly IThreadSummary[];
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  onClose: () => void;
}) {
  const { detail, error } = useResourceDetail(
    workspaceId,
    resource.id,
    transport,
  );
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <ResourceDialogContent
        resource={resource}
        workspaceId={workspaceId}
        threads={threads}
        transport={transport}
        onEvent={onEvent}
        onClose={onClose}
        detail={detail}
        error={error}
      />
    </Dialog>
  );
}
