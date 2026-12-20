import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IArtifactSummary,
  IBoardSummary,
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

type IThreadAssets = {
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  sites: ISite[] | null;
};

type ISettledAssets = [
  PromiseSettledResult<IArtifactSummary[]>,
  PromiseSettledResult<ISite[]>,
  PromiseSettledResult<IBoardSummary[]>,
];

const loadThreadAssets = async (
  transport: IShellTransport,
  threadId: string,
): Promise<{ assets: IThreadAssets; errors: string[] }> => {
  const results = (await Promise.allSettled([
    transport.listThreadArtifacts
      ? transport.listThreadArtifacts(threadId).then(next => next.artifacts)
      : Promise.resolve([]),
    transport.listThreadSites
      ? transport.listThreadSites(threadId).then(next => next.sites)
      : Promise.resolve([]),
    transport.listThreadBoards
      ? transport.listThreadBoards(threadId).then(next => next.boards)
      : Promise.resolve([]),
  ])) as ISettledAssets;
  const errors = results
    .filter(result => result.status === "rejected")
    .map(result => errorText((result as PromiseRejectedResult).reason));
  return {
    assets: {
      artifacts: results[0].status === "fulfilled" ? results[0].value : [],
      sites: results[1].status === "fulfilled" ? results[1].value : [],
      boards: results[2].status === "fulfilled" ? results[2].value : [],
    },
    errors,
  };
};

const useThreadAssets = (
  transport: IShellTransport,
  threadId: string,
  refreshKey: number | string,
) => {
  const [assets, setAssets] = React.useState<IThreadAssets>({
    artifacts: null,
    sites: null,
    boards: null,
  });
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!threadId) return;
    if (typeof refreshKey === "number" && refreshKey < 0) return;
    let alive = true;
    void loadThreadAssets(transport, threadId).then(result => {
      if (!alive) return;
      setAssets(result.assets);
      setError(result.errors.join(" · "));
    });
    return () => {
      alive = false;
    };
  }, [refreshKey, threadId, transport]);
  return { ...assets, error };
};

type IAssetsBodyProps = {
  loading: boolean;
  count: number;
  styleGuide: IProjectStyleGuide | null;
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  sites: readonly ISite[];
  resources: readonly IThreadResourceLink[];
  onOpenArtifact: (artifactId: string) => void;
  onOpenBoard: (boardId: string) => void;
  onOpenStyleGuide: () => void;
};

function AssetsSectionBody({
  loading,
  count,
  styleGuide,
  artifacts,
  boards,
  sites,
  resources,
  onOpenArtifact,
  onOpenBoard,
  onOpenStyleGuide,
}: IAssetsBodyProps) {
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
      boards={boards}
      sites={sites}
      resources={resources}
      onOpenArtifact={onOpenArtifact}
      onOpenBoard={onOpenBoard}
      onOpenStyleGuide={onOpenStyleGuide}
    />
  );
}

type IAssetsSectionProps = {
  snapshot: NonNullable<ShellState["snapshot"]>;
  api: ShellApi;
  styleGuide: IProjectStyleGuide | null;
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  sites: ISite[] | null;
  error: string;
  onOpenStyleGuide: () => void;
};

function AssetsSection({
  snapshot,
  api,
  styleGuide,
  artifacts,
  boards,
  sites,
  error,
  onOpenStyleGuide,
}: IAssetsSectionProps) {
  const resources = splitThreadResourceLinks(snapshot.resourceLinks).assets;
  const artifactList = artifacts ?? [];
  const boardList = boards ?? [];
  const siteList = sites ?? [];
  const nonBoardResources = resources.filter(
    resource => resource.kind !== "jam_board",
  );
  const count =
    artifactList.length +
    boardList.length +
    siteList.length +
    nonBoardResources.length +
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
        loading={artifacts === null || sites === null || boards === null}
        count={count}
        styleGuide={styleGuide}
        artifacts={artifactList}
        boards={boardList}
        sites={siteList}
        resources={nonBoardResources}
        onOpenArtifact={artifactId =>
          api.openArtifact(snapshot.thread.id, artifactId)
        }
        onOpenBoard={boardId => api.openBoard(snapshot.thread.id, boardId)}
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
  const refreshKey = `${snapshot.messages.length}:${snapshot.resourceLinks.length}`;
  const { artifacts, boards, sites, error } = useThreadAssets(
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
        boards={boards}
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
