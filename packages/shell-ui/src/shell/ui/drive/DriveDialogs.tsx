import * as React from "react";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import {
  ArchiveArtifactDialog,
  RenameArtifactDialog,
} from "../ArtifactDialogs";

export function DriveDialogs({
  renaming,
  archiving,
  transport,
  onCloseRename,
  onCloseArchive,
  onChanged,
}: {
  renaming: IArtifactSummary | null;
  archiving: IArtifactSummary | null;
  transport: IShellTransport;
  onCloseRename: () => void;
  onCloseArchive: () => void;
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
      {archiving ? (
        <ArchiveArtifactDialog
          artifact={archiving}
          transport={transport}
          onClose={onCloseArchive}
          onArchived={onChanged}
        />
      ) : null}
    </>
  );
}
