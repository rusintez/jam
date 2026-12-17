import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { DeleteArtifactDialog, RenameArtifactDialog } from "../ArtifactDialogs";

export function DriveDialogs({
  renaming,
  deleting,
  transport,
  onCloseRename,
  onCloseDelete,
  onChanged,
}: {
  renaming: IArtifactSummary | null;
  deleting: IArtifactSummary | null;
  transport: IShellTransport;
  onCloseRename: () => void;
  onCloseDelete: () => void;
  onChanged: () => void;
}) {
  return (
    <>
      {renaming ? (
        <RenameArtifactDialog
          artifact={renaming}
          transport={transport}
          onClose={onCloseRename}
          onRenamed={onChanged}
        />
      ) : null}
      {deleting ? (
        <DeleteArtifactDialog
          artifact={deleting}
          transport={transport}
          onClose={onCloseDelete}
          onDeleted={onChanged}
        />
      ) : null}
    </>
  );
}
