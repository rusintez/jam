import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type {
  IResource,
  IResourceDetail,
  IThreadSummary,
  IWorkspaceEvent,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../transport/types";

export const resourceErrorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const parseConfig = (text: string) => {
  try {
    const parsed: unknown = JSON.parse(text || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: "Config must be a JSON object" };
    }
    return { config: parsed as Record<string, unknown> };
  } catch {
    return { error: "Config must be valid JSON" };
  }
};

const persistResourceEdit = async (input: {
  resource: IResource;
  detail: IResourceDetail;
  workspaceId: string;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  name: string;
  configText: string;
}): Promise<string | null> => {
  const name = input.name.trim();
  if (!name) return "Name is required";
  let config: Record<string, unknown> | undefined;
  if (!input.detail.configMasked) {
    const parsed = parseConfig(input.configText);
    if (parsed.error) return parsed.error;
    config = parsed.config;
  }
  if (!input.transport.updateWorkspaceResource) {
    return "Editing resources is unavailable";
  }
  try {
    const updated = await input.transport.updateWorkspaceResource(
      input.workspaceId,
      input.resource.id,
      { name, ...(config ? { config } : {}) },
    );
    input.onEvent({ type: "resource.updated", resource: updated });
    return null;
  } catch (error) {
    return resourceErrorText(error, "Could not update resource");
  }
};

const useResourceEdit = (input: {
  resource: IResource;
  detail: IResourceDetail;
  workspaceId: string;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
}) => {
  const [name, setName] = React.useState(input.resource.name);
  const [configText, setConfigText] = React.useState(() =>
    input.detail.configMasked
      ? ""
      : JSON.stringify(input.detail.config ?? {}, null, 2),
  );
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    const failure = await persistResourceEdit({ ...input, name, configText });
    setBusy(false);
    if (failure) setError(failure);
    else setSaved(true);
  };
  const editName = (value: string) => {
    setName(value);
    setSaved(false);
    setError("");
  };
  const editConfig = (value: string) => {
    setConfigText(value);
    setSaved(false);
    setError("");
  };
  return { name, editName, configText, editConfig, error, saved, busy, save };
};

type IResourceEditForm = {
  name: string;
  editName: (value: string) => void;
  configText: string;
  editConfig: (value: string) => void;
  error: string;
  saved: boolean;
  busy: boolean;
  save: () => Promise<void>;
};

function ResourceNameField({
  form,
  resource,
}: {
  form: IResourceEditForm;
  resource: IResource;
}) {
  return (
    <div className="shell-settings-form">
      <Field name="resource-name">
        <FieldLabel>Name</FieldLabel>
        <Input
          name="resource-name"
          value={form.name}
          onValueChange={form.editName}
          placeholder="Resource name"
        />
      </Field>
      <Button
        data-variant="solid"
        disabled={form.busy || form.name.trim() === resource.name}
        onClick={() => void form.save()}
      >
        {form.busy ? "Saving…" : "Save details"}
      </Button>
    </div>
  );
}

function ResourceConfigField({
  form,
  masked,
}: {
  form: IResourceEditForm;
  masked: boolean;
}) {
  if (masked) {
    return (
      <p className="shell-resource-masked">
        Secret config is write-only and hidden. Rename or remove the resource
        here; rotate its config through CoS or MCP.
      </p>
    );
  }
  return (
    <Field name="resource-config">
      <FieldLabel>Config JSON</FieldLabel>
      <textarea
        className="shell-resource-textarea"
        name="resource-config"
        value={form.configText}
        onChange={event => form.editConfig(event.currentTarget.value)}
        spellCheck={false}
      />
    </Field>
  );
}

export function ResourceEditSection({
  resource,
  detail,
  workspaceId,
  transport,
  onEvent,
}: {
  resource: IResource;
  detail: IResourceDetail;
  workspaceId: string;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
}) {
  const form = useResourceEdit({
    resource,
    detail,
    workspaceId,
    transport,
    onEvent,
  });
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Details</h2>
        <span>{resource.kind.replaceAll("_", " ")}</span>
      </div>
      <ResourceNameField form={form} resource={resource} />
      <ResourceConfigField form={form} masked={detail.configMasked} />
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      {form.saved ? (
        <p className="shell-form-success" role="status">
          Resource details saved.
        </p>
      ) : null}
    </section>
  );
}

const useThreadLinks = (
  resource: IResource,
  detail: IResourceDetail,
  transport: IShellTransport,
) => {
  const [linked, setLinked] = React.useState(
    () => new Set(detail.linkedThreadIds),
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const toggle = (threadId: string) => {
    if (busyId) return;
    const isLinked = linked.has(threadId);
    const action = isLinked
      ? transport.unlinkThreadResource?.(threadId, resource.id)
      : transport.linkThreadResource?.(threadId, resource.id);
    if (!action) {
      setError("Updating thread links is unavailable");
      return;
    }
    setBusyId(threadId);
    setError("");
    void action
      .then(() => {
        setLinked(current => {
          const next = new Set(current);
          if (isLinked) next.delete(threadId);
          else next.add(threadId);
          return next;
        });
      })
      .catch(cause =>
        setError(resourceErrorText(cause, "Could not update link")),
      )
      .finally(() => setBusyId(null));
  };
  return { linked, busyId, error, toggle };
};

function ResourceThreadRow({
  thread,
  linked,
  busy,
  disabled,
  onToggle,
}: {
  thread: IThreadSummary;
  linked: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="shell-resource-thread-row">
      <span>{thread.title}</span>
      <Button disabled={disabled} onClick={onToggle}>
        {busy ? "Updating…" : linked ? "Unlink" : "Link"}
      </Button>
    </div>
  );
}

export function ResourceThreadsSection({
  resource,
  detail,
  threads,
  transport,
}: {
  resource: IResource;
  detail: IResourceDetail;
  threads: readonly IThreadSummary[];
  transport: IShellTransport;
}) {
  const links = useThreadLinks(resource, detail, transport);
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Linked threads</h2>
        <span>{links.linked.size} linked</span>
      </div>
      {threads.length === 0 ? (
        <p className="shell-settings-note">No threads in this workspace.</p>
      ) : (
        <div className="shell-resource-thread-list">
          {threads.map(thread => (
            <ResourceThreadRow
              key={thread.id}
              thread={thread}
              linked={links.linked.has(thread.id)}
              busy={links.busyId === thread.id}
              disabled={links.busyId !== null}
              onToggle={() => links.toggle(thread.id)}
            />
          ))}
        </div>
      )}
      {links.error ? (
        <p className="shell-form-error" role="alert">
          {links.error}
        </p>
      ) : null}
    </section>
  );
}

const useResourceDelete = (input: {
  resource: IResource;
  workspaceId: string;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  onClose: () => void;
}) => {
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const request = () => {
    if (busy) return;
    if (!input.transport.deleteWorkspaceResource) {
      setError("Deleting resources is unavailable");
      return;
    }
    setBusy(true);
    setError("");
    void input.transport
      .deleteWorkspaceResource(input.workspaceId, input.resource.id)
      .then(() => {
        input.onEvent({
          type: "resource.deleted",
          resourceId: input.resource.id,
        });
        input.onClose();
      })
      .catch(cause => {
        setError(resourceErrorText(cause, "Could not delete resource"));
        setBusy(false);
      });
  };
  const action = () => {
    if (confirming) request();
    else setConfirming(true);
  };
  return { confirming, busy, error, action };
};

export function ResourceDeleteSection({
  resource,
  workspaceId,
  transport,
  onEvent,
  onClose,
}: {
  resource: IResource;
  workspaceId: string;
  transport: IShellTransport;
  onEvent: (event: IWorkspaceEvent) => void;
  onClose: () => void;
}) {
  const removal = useResourceDelete({
    resource,
    workspaceId,
    transport,
    onEvent,
    onClose,
  });
  return (
    <section className="shell-settings-section shell-settings-danger">
      <div className="shell-settings-section-head">
        <h2>Remove resource</h2>
        <span>Removes it from linked threads</span>
      </div>
      {removal.error ? (
        <p className="shell-form-error" role="alert">
          {removal.error}
        </p>
      ) : null}
      <Button disabled={removal.busy} onClick={removal.action}>
        {removal.busy
          ? "Deleting…"
          : removal.confirming
            ? "Confirm delete resource"
            : "Delete resource"}
      </Button>
    </section>
  );
}
