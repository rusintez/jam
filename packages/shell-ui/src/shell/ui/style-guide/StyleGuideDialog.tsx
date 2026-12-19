import * as React from "react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { IProjectStyleGuide } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";
import {
  StyleGuideActions,
  StyleGuideFields,
  type IStyleGuideActions,
  type IStyleGuideData,
} from "./StyleGuideForm";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load style guide";

const useStyleGuideData = (
  transport: IShellTransport,
  workspaceId: string,
  projectId: string,
): IStyleGuideData => {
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
  data: IStyleGuideData,
): IStyleGuideActions => {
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
          Stored as DESIGN.md and injected into Breezy for every thread in{" "}
          {projectName}. This project guide overrides the company guide.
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
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-style-guide-dialog"
      >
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
