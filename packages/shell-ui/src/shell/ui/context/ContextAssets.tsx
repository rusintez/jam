import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IArtifactSummary,
  IProjectStyleGuide,
  ISite,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { splitThreadResourceLinks } from "../../engine/context";
import type { IShellTransport } from "../../transport/types";
import { AssetRows } from "./ContextAssetRows";
import {
  ContextStyleGuideDialog,
  useThreadStyleGuide,
} from "./ContextStyleGuide";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load assets";

const useThreadAssets = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number,
) => {
  const [artifacts, setArtifacts] = React.useState<IArtifactSummary[] | null>(
    null,
  );
  const [sites, setSites] = React.useState<ISite[] | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!threadId || refreshKey < 0) return;
    let alive = true;
    const loadArtifacts = transport.listThreadArtifacts
      ? transport.listThreadArtifacts(threadId).then(next => next.artifacts)
      : Promise.resolve([]);
    const loadSites = transport.listThreadSites
      ? transport.listThreadSites(threadId).then(next => next.sites)
      : Promise.resolve([]);
    void Promise.allSettled([loadArtifacts, loadSites]).then(results => {
      if (!alive) return;
      const errors: string[] = [];
      if (results[0].status === "fulfilled") setArtifacts(results[0].value);
      else {
        setArtifacts(current => current ?? []);
        errors.push(errorText(results[0].reason));
      }
      if (results[1].status === "fulfilled") setSites(results[1].value);
      else {
        setSites(current => current ?? []);
        errors.push(errorText(results[1].reason));
      }
      setError(errors.join(" · "));
    });
    return () => {
      alive = false;
    };
  }, [refreshKey, threadId, transport]);
  return { artifacts, sites, error };
};

function AssetsSectionBody({
  loading,
  count,
  styleGuide,
  artifacts,
  sites,
  resources,
  onOpenArtifact,
  onOpenStyleGuide,
}: {
  loading: boolean;
  count: number;
  styleGuide: IProjectStyleGuide | null;
  artifacts: readonly IArtifactSummary[];
  sites: readonly ISite[];
  resources: readonly IThreadResourceLink[];
  onOpenArtifact: (artifactId: string) => void;
  onOpenStyleGuide: () => void;
}) {
  if (loading && count === 0) {
    return (
      <div className="shell-context-empty">
        <p>Loading assets…</p>
      </div>
    );
  }
  if (count === 0) {
    return (
      <div className="shell-context-empty">
        <p>No assets in this thread yet.</p>
        <span>
          Sites, docs, decks, files, and linked resources created or referenced
          here appear automatically.
        </span>
      </div>
    );
  }
  return (
    <AssetRows
      styleGuide={styleGuide}
      artifacts={artifacts}
      sites={sites}
      resources={resources}
      onOpenArtifact={onOpenArtifact}
      onOpenStyleGuide={onOpenStyleGuide}
    />
  );
}

function AssetsSection({
  snapshot,
  api,
  styleGuide,
  artifacts,
  sites,
  error,
  onOpenStyleGuide,
}: {
  snapshot: NonNullable<ShellState["snapshot"]>;
  api: ShellApi;
  styleGuide: IProjectStyleGuide | null;
  artifacts: IArtifactSummary[] | null;
  sites: ISite[] | null;
  error: string;
  onOpenStyleGuide: () => void;
}) {
  const resources = splitThreadResourceLinks(snapshot.resourceLinks).assets;
  const artifactList = artifacts ?? [];
  const siteList = sites ?? [];
  const count =
    artifactList.length +
    siteList.length +
    resources.length +
    (styleGuide ? 1 : 0);
  return (
    <section className="shell-context-section shell-context-assets">
      <div className="shell-context-section-head">
        <h3>Assets</h3>
      </div>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <AssetsSectionBody
        loading={artifacts === null || sites === null}
        count={count}
        styleGuide={styleGuide}
        artifacts={artifactList}
        sites={siteList}
        resources={resources}
        onOpenArtifact={artifactId =>
          api.openArtifact(snapshot.thread.id, artifactId)
        }
        onOpenStyleGuide={onOpenStyleGuide}
      />
    </section>
  );
}

function ContextAssetsReady({
  state,
  api,
  transport,
  snapshot,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  snapshot: NonNullable<ShellState["snapshot"]>;
}) {
  const [styleOpen, setStyleOpen] = React.useState(false);
  const [styleRevision, setStyleRevision] = React.useState(0);
  const refreshKey = snapshot.messages.length;
  const { artifacts, sites, error } = useThreadAssets(
    transport,
    snapshot.thread.id,
    refreshKey,
  );
  const styleGuide = useThreadStyleGuide(
    transport,
    snapshot.thread.workspaceId,
    snapshot.thread.projectId,
    `${refreshKey}:${styleRevision}`,
  );
  return (
    <>
      <AssetsSection
        snapshot={snapshot}
        api={api}
        styleGuide={styleGuide}
        artifacts={artifacts}
        sites={sites}
        error={error}
        onOpenStyleGuide={() => setStyleOpen(true)}
      />
      <ContextStyleGuideDialog
        open={styleOpen}
        state={state}
        transport={transport}
        snapshot={snapshot}
        onClose={() => {
          setStyleOpen(false);
          setStyleRevision(value => value + 1);
        }}
      />
    </>
  );
}

export function ContextAssets({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <ContextAssetsReady
      state={state}
      api={api}
      transport={transport}
      snapshot={snapshot}
    />
  );
}
