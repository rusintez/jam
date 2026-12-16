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
import { Textarea } from "@ui-sdk/react/textarea";
import type { IProjectStyleGuide } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load style guide";

const PLACEHOLDER = `# Design System
> Project-specific DESIGN.md style guide.

## 1. Visual Theme & Atmosphere
- Visual style:
- Color stance:

## 2. Color
- Primary:
- Secondary:
- Surface:
- Text:

## 3. Typography
- Families:
- Scale:

## 4. Spacing & Grid
- Spacing scale:

## 5. Components
- Buttons:
- Cards:

## 6. Motion & Interaction
- Transitions:

## 7. Voice & Brand
- Tone:

## 8. Anti-patterns
- Avoid:`;

const useStyleGuideData = (
  transport: IShellTransport,
  workspaceId: string,
  projectId: string,
) => {
  const [guide, setGuide] = React.useState<IProjectStyleGuide | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [name, setName] = React.useState("DESIGN.md");
  const [content, setContent] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let alive = true;
    transport
      .getProjectStyleGuide?.(workspaceId, projectId)
      .then(next => {
        if (!alive) return;
        setGuide(next.styleGuide);
        if (next.styleGuide) {
          setName(next.styleGuide.name);
          setContent(next.styleGuide.content);
        }
        setLoaded(true);
      })
      .catch(nextError => {
        if (!alive) return;
        setError(errorText(nextError));
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [projectId, transport, workspaceId]);
  return {
    guide,
    setGuide,
    loaded,
    name,
    setName,
    content,
    setContent,
    error,
    setError,
  };
};

const useStyleGuideActions = (
  transport: IShellTransport,
  workspaceId: string,
  projectId: string,
  data: ReturnType<typeof useStyleGuideData>,
) => {
  const [busy, setBusy] = React.useState(false);
  const save = () => {
    if (!transport.setProjectStyleGuide || !data.content.trim() || busy) return;
    setBusy(true);
    data.setError("");
    void transport
      .setProjectStyleGuide(workspaceId, projectId, {
        name: data.name.trim() || "DESIGN.md",
        content: data.content.trim(),
      })
      .then(next => {
        data.setGuide(next.styleGuide);
        setBusy(false);
      })
      .catch(nextError => {
        data.setError(errorText(nextError));
        setBusy(false);
      });
  };
  const clear = () => {
    if (!transport.deleteProjectStyleGuide || busy) return;
    setBusy(true);
    data.setError("");
    void transport
      .deleteProjectStyleGuide(workspaceId, projectId)
      .then(() => {
        data.setGuide(null);
        data.setContent("");
        setBusy(false);
      })
      .catch(nextError => {
        data.setError(errorText(nextError));
        setBusy(false);
      });
  };
  return { busy, save, clear };
};

function StyleGuideFields({
  data,
  canEdit,
}: {
  data: ReturnType<typeof useStyleGuideData>;
  canEdit: boolean;
}) {
  return (
    <>
      <Field name="style-guide-name">
        <FieldLabel>Name</FieldLabel>
        <Input
          name="style-guide-name"
          disabled={!canEdit}
          value={data.name}
          onValueChange={data.setName}
        />
      </Field>
      <Field name="style-guide-content">
        <FieldLabel>DESIGN.md</FieldLabel>
        <Textarea
          name="style-guide-content"
          className="shell-style-guide-content"
          disabled={!canEdit}
          rows={16}
          value={data.content}
          onValueChange={data.setContent}
          placeholder={PLACEHOLDER}
        />
      </Field>
      {data.error ? (
        <p className="shell-form-error" role="alert">
          {data.error}
        </p>
      ) : null}
    </>
  );
}

function StyleGuideActions({
  data,
  actions,
  canEdit,
}: {
  data: ReturnType<typeof useStyleGuideData>;
  actions: ReturnType<typeof useStyleGuideActions>;
  canEdit: boolean;
}) {
  return (
    <div className="shell-modal-actions shell-style-guide-actions">
      {canEdit && data.guide ? (
        <Button disabled={actions.busy} onClick={actions.clear}>
          Clear
        </Button>
      ) : (
        <span />
      )}
      <div className="shell-skill-actions-right">
        <DialogClose>{canEdit ? "Cancel" : "Close"}</DialogClose>
        {canEdit ? (
          <Button
            data-variant="solid"
            disabled={actions.busy || !data.content.trim()}
            onClick={actions.save}
          >
            {actions.busy ? "Saving…" : "Save DESIGN.md"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function StyleGuideHeader({
  projectName,
  onClose,
}: {
  projectName: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          Project style guide
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Stored as DESIGN.md and injected into Astra for every thread in{" "}
          {projectName}.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close style guide" onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

export function StyleGuideDialog({
  transport,
  workspaceId,
  projectId,
  projectName,
  canEdit,
  onClose,
}: {
  transport: IShellTransport;
  workspaceId: string;
  projectId: string;
  projectName: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const data = useStyleGuideData(transport, workspaceId, projectId);
  const actions = useStyleGuideActions(transport, workspaceId, projectId, data);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-style-guide-dialog">
        <StyleGuideHeader projectName={projectName} onClose={onClose} />
        {!data.loaded ? (
          <div className="shell-workspace-loading">
            <span className="shell-spinner" aria-hidden="true" />
            Loading style guide…
          </div>
        ) : (
          <>
            <StyleGuideFields data={data} canEdit={canEdit} />
            <StyleGuideActions
              data={data}
              actions={actions}
              canEdit={canEdit}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
