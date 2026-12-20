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
      <Field>
        <FieldLabel>Title</FieldLabel>
        <Input
          name="site-title"
          value={form.title}
          onChange={event => form.setTitle(event.currentTarget.value)}
        />
      </Field>
      <Field>
        <FieldLabel>Slug</FieldLabel>
        <Input
          name="site-slug"
          value={form.slug}
          onChange={event => form.setSlug(event.currentTarget.value)}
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
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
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
              variant="default"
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
const useArchiveSite = (
  site: ISite,
  transport: IShellTransport,
  onArchived: () => void,
) => {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const archive = () => {
    if (!transport.archiveSite || busy) return;
    setBusy(true);
    setError("");
    void transport
      .archiveSite(site.id)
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

export function ArchiveSiteDialog({
  site,
  transport,
  onClose,
  onArchived,
}: {
  site: ISite;
  transport: IShellTransport;
  onClose: () => void;
  onArchived: () => void;
}) {
  const deletion = useArchiveSite(site, transport, onArchived);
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
        <DialogHeader
          title="Archive site"
          description={`Archive ${site.title} from ${site.slug}.breezy.zsx.app? The public URL stops serving; the server in the sandbox keeps running.`}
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
              {deletion.busy ? "Archiving…" : "Archive site"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
