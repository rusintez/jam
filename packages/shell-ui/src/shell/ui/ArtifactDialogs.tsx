import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

function ArtifactDialogHeader({
  title,
  description,
  onClose,
}: {
  title: string;
  description: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">{title}</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {description}
        </DialogDescription>
      </div>
      <DialogClose aria-label={`Close ${title}`} onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

type IRenameArtifactForm = {
  title: string;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  error: string;
  busy: boolean;
  save: () => void;
};

const useRenameArtifact = (
  artifact: IArtifactSummary,
  transport: IShellTransport,
  onRenamed: () => void,
): IRenameArtifactForm => {
  const [title, setTitle] = React.useState(artifact.title);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const save = () => {
    if (!transport.renameArtifact || !title.trim() || busy) return;
    setBusy(true);
    setError("");
    void transport
      .renameArtifact(artifact.id, { title: title.trim() })
      .then(() => {
        setBusy(false);
        onRenamed();
      })
      .catch(nextError => {
        setBusy(false);
        setError(errorText(nextError));
      });
  };
  return { title, setTitle, error, busy, save };
};

function RenameArtifactFields({ form }: { form: IRenameArtifactForm }) {
  return (
    <>
      <Field>
        <FieldLabel>Title</FieldLabel>
        <Input
          name="artifact-title"
          value={form.title}
          onChange={event => form.setTitle(event.currentTarget.value)}
        />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <span />
        <div className="shell-skill-actions-right">
          <DialogClose>Cancel</DialogClose>
          <Button
            variant="default"
            disabled={form.busy || !form.title.trim()}
            onClick={form.save}
          >
            {form.busy ? "Saving…" : "Save title"}
          </Button>
        </div>
      </div>
    </>
  );
}

export function RenameArtifactDialog({
  artifact,
  transport,
  onClose,
  onRenamed,
}: {
  artifact: IArtifactSummary;
  transport: IShellTransport;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const form = useRenameArtifact(artifact, transport, onRenamed);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <ArtifactDialogHeader
          title="Rename artifact"
          description="Change the display name shown in Drive and Studio."
          onClose={onClose}
        />
        <RenameArtifactFields form={form} />
      </DialogContent>
    </Dialog>
  );
}

const useArchiveArtifact = (
  artifact: IArtifactSummary,
  transport: IShellTransport,
  onArchived: () => void,
) => {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const archive = () => {
    if (!transport.archiveArtifact || busy) return;
    setBusy(true);
    setError("");
    void transport
      .archiveArtifact(artifact.id)
      .then(() => {
        setBusy(false);
        onArchived();
      })
      .catch(nextError => {
        setBusy(false);
        setError(errorText(nextError));
      });
  };
  return { error, busy, archive };
};

export function ArchiveArtifactDialog({
  artifact,
  transport,
  onClose,
  onArchived,
}: {
  artifact: IArtifactSummary;
  transport: IShellTransport;
  onClose: () => void;
  onArchived: () => void;
}) {
  const deletion = useArchiveArtifact(artifact, transport, onArchived);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <ArtifactDialogHeader
          title="Archive artifact"
          description={`Archive ${artifact.title}? It will be hidden from Drive and Studio and kept for the archive view.`}
          onClose={onClose}
        />
        {deletion.error ? (
          <p className="shell-form-error" role="alert">
            {deletion.error}
          </p>
        ) : null}
        <div className="shell-modal-actions">
          <span />
          <div className="shell-skill-actions-right">
            <DialogClose>Cancel</DialogClose>
            <Button disabled={deletion.busy} onClick={deletion.archive}>
              {deletion.busy ? "Archiving…" : "Archive artifact"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
