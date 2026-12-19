import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { IWorkspaceStyleGuideBuildResponse } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const useUrlBuild = (
  workspaceId: string,
  transport: IShellTransport,
  disabled: boolean,
  onBuilt: (result: IWorkspaceStyleGuideBuildResponse) => void,
) => {
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || disabled || !url.trim()) return;
    if (!transport.buildWorkspaceStyleGuideFromUrl) {
      setError("Website import is unavailable");
      return;
    }
    setBusy(true);
    setError("");
    setWarnings([]);
    try {
      const result = await transport.buildWorkspaceStyleGuideFromUrl(
        workspaceId,
        { url: url.trim() },
      );
      setWarnings(result.warnings);
      onBuilt(result);
    } catch (cause) {
      setError(errorText(cause, "Could not build a guide from that website."));
    } finally {
      setBusy(false);
    }
  };
  return { url, setUrl, busy, error, warnings, submit };
};

function UrlFormBody({
  url,
  setUrl,
  busy,
  disabled,
  buttonLabel,
  onSubmit,
}: {
  url: string;
  setUrl: (value: string) => void;
  busy: boolean;
  disabled: boolean;
  buttonLabel: string;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const unavailable = busy || disabled;
  return (
    <form
      className="shell-style-guide-url-form"
      onSubmit={e => void onSubmit(e)}
    >
      <Field>
        <FieldLabel>Company website URL</FieldLabel>
        <Input
          name="company-style-guide-url"
          type="text"
          inputMode="url"
          autoComplete="url"
          placeholder="https://acme.com"
          value={url}
          disabled={unavailable}
          onChange={event => setUrl(event.currentTarget.value)}
        />
      </Field>
      <div className="shell-settings-form">
        <Button
          type="submit"
          variant="default"
          disabled={unavailable || !url.trim()}
        >
          {busy ? "Reading website…" : buttonLabel}
        </Button>
      </div>
    </form>
  );
}

export function StyleGuideUrlForm({
  workspaceId,
  transport,
  disabled = false,
  title = "Build from your company website",
  hint = "Paste your public website URL. Breezy extracts your colors, typography, voice cues, and a reusable component library into a DESIGN.md guide for threads and Studio assets.",
  buttonLabel = "Build brand guide & component library",
  onBuilt,
}: {
  workspaceId: string;
  transport: IShellTransport;
  disabled?: boolean;
  title?: string;
  hint?: string;
  buttonLabel?: string;
  onBuilt: (result: IWorkspaceStyleGuideBuildResponse) => void;
}) {
  const build = useUrlBuild(workspaceId, transport, disabled, onBuilt);
  return (
    <div className="shell-style-guide-url">
      <div className="shell-style-guide-url-head">
        <h3>{title}</h3>
        <p className="shell-field-hint">{hint}</p>
      </div>
      <UrlFormBody
        url={build.url}
        setUrl={build.setUrl}
        busy={build.busy}
        disabled={disabled}
        buttonLabel={buttonLabel}
        onSubmit={build.submit}
      />
      {build.error ? (
        <p role="alert" className="shell-form-error">
          {build.error}
        </p>
      ) : null}
      {build.warnings.length > 0 ? (
        <p role="status" className="shell-field-hint">
          {build.warnings.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
