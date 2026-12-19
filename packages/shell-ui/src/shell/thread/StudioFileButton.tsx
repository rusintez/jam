import * as React from "react";
import { useInRouterContext, useLocation, useNavigate } from "react-router-dom";
import { studioSearch } from "../engine/studio-preview";
import {
  ShellViewContext,
  type IShellViewContext,
} from "../ui/shell-view-context";

type IOpenFile = IShellViewContext["transport"]["openFileArtifact"];

type IStudioFileButtonProps = {
  fileId: string;
  label: string;
  className: string;
  onError?: (message: string) => void;
  children: React.ReactNode;
};

const fileOpenError = (error: unknown) =>
  error instanceof Error ? error.message : "Could not open file in Studio";

function RoutedStudioFileButton({
  fileId,
  label,
  className,
  onError,
  children,
  openFileArtifact,
}: IStudioFileButtonProps & { openFileArtifact: NonNullable<IOpenFile> }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = React.useState(false);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    onError?.("");
    try {
      const target = await openFileArtifact(fileId);
      const search = studioSearch(location.search, {
        artifactId: target.artifactId,
        versionId: target.versionId,
      });
      navigate({ pathname: location.pathname, search });
    } catch (error) {
      onError?.(fileOpenError(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title="Open in Studio"
      disabled={busy}
      onClick={() => void open()}
    >
      {children}
    </button>
  );
}

export function StudioFileButton(props: IStudioFileButtonProps) {
  const routed = useInRouterContext();
  const view = React.useContext(ShellViewContext);
  const openFileArtifact = view?.transport.openFileArtifact;
  if (!routed || !openFileArtifact) {
    return <div className={props.className}>{props.children}</div>;
  }
  return (
    <RoutedStudioFileButton {...props} openFileArtifact={openFileArtifact} />
  );
}
