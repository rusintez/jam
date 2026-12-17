import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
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
      <Field name="artifact-title">
        <FieldLabel>Title</FieldLabel>
        <Input
          name="artifact-title"
          value={form.title}
          onValueChange={form.setTitle}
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
            data-variant="solid"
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
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-site-dialog">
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

const useDeleteArtifact = (
  artifact: IArtifactSummary,
  transport: IShellTransport,
  onDeleted: () => void,
) => {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const remove = () => {
    if (!transport.deleteArtifact || busy) return;
    setBusy(true);
    setError("");
    void transport
      .deleteArtifact(artifact.id)
      .then(() => {
        setBusy(false);
        onDeleted();
      })
      .catch(nextError => {
        setBusy(false);
        setError(errorText(nextError));
      });
  };
  return { error, busy, remove };
};

export function DeleteArtifactDialog({
  artifact,
  transport,
  onClose,
  onDeleted,
}: {
  artifact: IArtifactSummary;
  transport: IShellTransport;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const deletion = useDeleteArtifact(artifact, transport, onDeleted);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-site-dialog">
        <ArtifactDialogHeader
          title="Delete artifact"
          description={`Delete ${artifact.title} and all of its stored versions and comments? This cannot be undone.`}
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
            <Button disabled={deletion.busy} onClick={deletion.remove}>
              {deletion.busy ? "Deleting…" : "Delete artifact"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
