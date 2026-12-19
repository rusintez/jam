import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IWorkspace, IWorkspaceSummary } from "@uikit/shell-api/contracts";
import { Building2Icon, ImageIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp,image/gif";

type IImageActions = {
  busy: boolean;
  error: string;
  upload: (file: File) => void;
  remove: () => void;
};

const useAccountImage = (
  accountId: string,
  transport: IShellTransport,
  onUpdated: (account: IWorkspaceSummary) => void,
): IImageActions => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const run = (action: Promise<IWorkspaceSummary>, fallback: string) => {
    setBusy(true);
    setError("");
    void action
      .then(next => {
        onUpdated(next);
        setBusy(false);
      })
      .catch(nextError => {
        setError(errorText(nextError, fallback));
        setBusy(false);
      });
  };
  const upload = (file: File) => {
    if (busy || !transport.uploadWorkspaceImage) {
      if (!transport.uploadWorkspaceImage) {
        setError("Uploading an image is unavailable");
      }
      return;
    }
    run(
      transport.uploadWorkspaceImage(accountId, file),
      "Could not update account image",
    );
  };
  const remove = () => {
    if (busy || !transport.removeWorkspaceImage) {
      if (!transport.removeWorkspaceImage) {
        setError("Removing the image is unavailable");
      }
      return;
    }
    run(
      transport.removeWorkspaceImage(accountId),
      "Could not remove account image",
    );
  };
  return { busy, error, upload, remove };
};

function ImagePreview({ account }: { account: IWorkspace }) {
  return (
    <div className="shell-settings-image-preview">
      {account.imageUrl ? (
        <img src={account.imageUrl} alt={`${account.name} image`} />
      ) : (
        <Building2Icon size={28} aria-hidden="true" />
      )}
    </div>
  );
}

function ImageControls({
  account,
  actions,
}: {
  account: IWorkspace;
  actions: IImageActions;
}) {
  return (
    <div className="shell-settings-image-controls">
      <label className="shell-settings-image-upload">
        <ImageIcon size={14} aria-hidden="true" />
        {actions.busy ? "Updating…" : "Upload image"}
        <input
          type="file"
          accept={ACCEPTED_TYPES}
          aria-label="Upload account image"
          disabled={actions.busy}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) actions.upload(file);
          }}
        />
      </label>
      {account.imageUrl ? (
        <Button disabled={actions.busy} onClick={actions.remove}>
          Remove image
        </Button>
      ) : null}
      <p className="shell-settings-note">
        PNG, JPEG, WebP, or GIF, up to 2 MB. Shown in the account switcher.
      </p>
    </div>
  );
}

export function AccountImageSection({
  account,
  transport,
  onUpdated,
}: {
  account: IWorkspace;
  transport: IShellTransport;
  onUpdated: (account: IWorkspaceSummary) => void;
}) {
  const actions = useAccountImage(account.id, transport, onUpdated);
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Account image</h2>
        <span>Shown in the switcher and menu</span>
      </div>
      <div className="shell-settings-image-row">
        <ImagePreview account={account} />
        <ImageControls account={account} actions={actions} />
      </div>
      {actions.error ? (
        <p className="shell-form-error" role="alert">
          {actions.error}
        </p>
      ) : null}
    </section>
  );
}
