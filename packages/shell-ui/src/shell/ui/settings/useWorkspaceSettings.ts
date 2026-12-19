import * as React from "react";
import type {
  IApprovalPolicy,
  IModelId,
  IThinkingLevel,
  IWorkspaceHome,
  IWorkspaceSummary,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import {
  effectiveModelSettings,
  normalizeThinkingLevel,
} from "../../engine/models";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

type ITeamState = {
  team: IWorkspaceTeam | null;
  loading: boolean;
  error: string;
};

export const useWorkspaceTeam = (
  transport: IShellTransport,
  workspaceId: string,
  revision = 0,
) => {
  const canFetch = Boolean(transport.getWorkspaceTeam && workspaceId);
  const [state, setState] = React.useState<ITeamState>({
    team: null,
    loading: canFetch,
    error: canFetch ? "" : "Team overview is unavailable",
  });
  React.useEffect(() => {
    const requestRevision = revision;
    if (!transport.getWorkspaceTeam || !workspaceId || requestRevision < 0) {
      return;
    }
    let alive = true;
    void transport
      .getWorkspaceTeam(workspaceId)
      .then(team => {
        if (alive) setState({ team, loading: false, error: "" });
      })
      .catch(error => {
        if (alive) {
          setState({
            team: null,
            loading: false,
            error: errorText(error, "Could not load team"),
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [revision, transport, workspaceId]);
  return state;
};

export type IWorkspaceRenameForm = {
  name: string;
  setName: (value: string) => void;
  error: string;
  saved: boolean;
  busy: boolean;
  dirty: boolean;
  submit: () => void;
};

export type IWorkspaceApprovalForm = {
  policy: IApprovalPolicy;
  setPolicy: (value: IApprovalPolicy) => void;
  error: string;
  saved: boolean;
  busy: boolean;
  dirty: boolean;
  submit: () => void;
};

export const useWorkspaceApprovalPolicy = (
  workspace: IWorkspaceHome["workspace"],
  transport: IShellTransport,
  onUpdated: (workspace: IWorkspaceSummary) => void,
): IWorkspaceApprovalForm => {
  const current = workspace.approvalPolicy ?? "destructive";
  const [policy, setPolicyState] = React.useState<IApprovalPolicy>(current);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const submit = () => {
    if (busy || policy === current) return;
    if (!transport.setWorkspaceApprovalPolicy) {
      setError("Approval policy settings are unavailable");
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    void transport
      .setWorkspaceApprovalPolicy(workspace.id, policy)
      .then(updated => {
        onUpdated(updated);
        setSaved(true);
        setBusy(false);
      })
      .catch(nextError => {
        setError(errorText(nextError, "Could not save approval policy"));
        setBusy(false);
      });
  };
  const setPolicy = (value: IApprovalPolicy) => {
    setPolicyState(value);
    setSaved(false);
    setError("");
  };
  return {
    policy,
    setPolicy,
    error,
    saved,
    busy,
    dirty: policy !== current,
    submit,
  };
};

export type IWorkspaceModelForm = {
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
  setModelId: (value: IModelId) => void;
  setThinkingLevel: (value: IThinkingLevel) => void;
  error: string;
  saved: boolean;
  busy: boolean;
  dirty: boolean;
  submit: () => void;
};

type IWorkspaceModelSave = {
  workspaceId: string;
  transport: IShellTransport;
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
  busy: boolean;
  dirty: boolean;
  onUpdated: (workspace: IWorkspaceSummary) => void;
  setError: (value: string) => void;
  setSaved: (value: boolean) => void;
  setBusy: (value: boolean) => void;
};

const saveWorkspaceModel = (input: IWorkspaceModelSave) => {
  if (input.busy || !input.dirty) return;
  if (!input.transport.setWorkspaceModel) {
    input.setError("Default model settings are unavailable");
    return;
  }
  input.setBusy(true);
  input.setError("");
  input.setSaved(false);
  void input.transport
    .setWorkspaceModel(input.workspaceId, {
      modelId: input.modelId,
      thinkingLevel: input.thinkingLevel,
    })
    .then(updated => {
      input.onUpdated(updated);
      input.setSaved(true);
      input.setBusy(false);
    })
    .catch(cause => {
      input.setError(errorText(cause, "Could not save default model"));
      input.setBusy(false);
    });
};

const markWorkspaceModelDirty = (
  setSaved: (value: boolean) => void,
  setError: (value: string) => void,
) => {
  setSaved(false);
  setError("");
};

export const useWorkspaceModel = (
  workspace: IWorkspaceHome["workspace"],
  transport: IShellTransport,
  onUpdated: (workspace: IWorkspaceSummary) => void,
): IWorkspaceModelForm => {
  const current = effectiveModelSettings(null, workspace);
  const [modelId, setModelIdState] = React.useState<IModelId>(current.modelId);
  const [thinkingLevel, setThinkingLevelState] = React.useState<IThinkingLevel>(
    current.thinkingLevel,
  );
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const dirty =
    modelId !== current.modelId || thinkingLevel !== current.thinkingLevel;
  const submit = () =>
    saveWorkspaceModel({
      workspaceId: workspace.id,
      transport,
      modelId,
      thinkingLevel,
      busy,
      dirty,
      onUpdated,
      setError,
      setSaved,
      setBusy,
    });
  const setModelId = (value: IModelId) => {
    setModelIdState(value);
    setThinkingLevelState(level => normalizeThinkingLevel(value, level));
    markWorkspaceModelDirty(setSaved, setError);
  };
  const setThinkingLevel = (value: IThinkingLevel) => {
    setThinkingLevelState(value);
    markWorkspaceModelDirty(setSaved, setError);
  };
  return {
    modelId,
    thinkingLevel,
    setModelId,
    setThinkingLevel,
    error,
    saved,
    busy,
    dirty,
    submit,
  };
};

export const useWorkspaceRename = (
  workspace: IWorkspaceHome["workspace"],
  transport: IShellTransport,
  onUpdated: (workspace: IWorkspaceSummary) => void,
): IWorkspaceRenameForm => {
  const [name, setNameState] = React.useState(workspace.name);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const submit = () => {
    const next = name.trim();
    if (!next || busy || next === workspace.name) return;
    if (!transport.renameWorkspace) {
      setError("Renaming is unavailable");
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    void transport
      .renameWorkspace(workspace.id, { name: next })
      .then(updated => {
        onUpdated(updated);
        setSaved(true);
        setBusy(false);
      })
      .catch(nextError => {
        setError(errorText(nextError, "Could not rename workspace"));
        setBusy(false);
      });
  };
  const setName = (value: string) => {
    setNameState(value);
    setSaved(false);
    setError("");
  };
  return {
    name,
    setName,
    error,
    saved,
    busy,
    dirty: name.trim().length > 0 && name.trim() !== workspace.name,
    submit,
  };
};
