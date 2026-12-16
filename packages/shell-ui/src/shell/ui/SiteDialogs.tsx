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
import type { ISite } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

function DialogHeader({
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

const useEditSite = (
  site: ISite,
  transport: IShellTransport,
  onSaved: () => void,
) => {
  const [title, setTitle] = React.useState(site.title);
  const [slug, setSlug] = React.useState(site.slug);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const save = () => {
    if (!transport.updateSite || !title.trim() || !slug.trim() || busy) return;
    setBusy(true);
    setError("");
    void transport
      .updateSite(site.id, { title: title.trim(), slug: slug.trim() })
      .then(() => {
        setBusy(false);
        onSaved();
      })
      .catch(nextError => {
        setBusy(false);
        setError(errorText(nextError));
      });
  };
  return { title, setTitle, slug, setSlug, error, busy, save };
};

function EditSiteFields({
  site,
  form,
}: {
  site: ISite;
  form: ReturnType<typeof useEditSite>;
}) {
  return (
    <>
      <Field name="site-title">
        <FieldLabel>Title</FieldLabel>
        <Input
          name="site-title"
          value={form.title}
          onValueChange={form.setTitle}
        />
      </Field>
      <Field name="site-slug">
        <FieldLabel>Slug</FieldLabel>
        <Input
          name="site-slug"
          value={form.slug}
          onValueChange={form.setSlug}
        />
        <span className="shell-field-hint">
          Host: {form.slug.trim() || site.slug}.breezy.zsx.app
        </span>
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
    </>
  );
}

export function EditSiteDialog({
  site,
  transport,
  onClose,
  onSaved,
}: {
  site: ISite;
  transport: IShellTransport;
  onClose: () => void;
  onSaved: () => void;
}) {
  const form = useEditSite(site, transport, onSaved);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-site-dialog">
        <DialogHeader
          title="Edit site"
          description="Title and public subdomain slug for this live site."
          onClose={onClose}
        />
        <EditSiteFields site={site} form={form} />
        <div className="shell-modal-actions">
          <span />
          <div className="shell-skill-actions-right">
            <DialogClose>Cancel</DialogClose>
            <Button
              data-variant="solid"
              disabled={form.busy || !form.title.trim() || !form.slug.trim()}
              onClick={form.save}
            >
              {form.busy ? "Saving…" : "Save site"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
const useDeleteSite = (
  site: ISite,
  transport: IShellTransport,
  onDeleted: () => void,
) => {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const remove = () => {
    if (!transport.deleteSite || busy) return;
    setBusy(true);
    setError("");
    void transport
      .deleteSite(site.id)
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

export function DeleteSiteDialog({
  site,
  transport,
  onClose,
  onDeleted,
}: {
  site: ISite;
  transport: IShellTransport;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const deletion = useDeleteSite(site, transport, onDeleted);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-site-dialog">
        <DialogHeader
          title="Remove site"
          description={`Remove ${site.title} from ${site.slug}.breezy.zsx.app? The server in the sandbox keeps running.`}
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
              {deletion.busy ? "Removing…" : "Remove site"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
