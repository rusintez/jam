import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { ISendMessageInput } from "@uikit/shell-api/contracts";
import type { ICreateThreadFormInput } from "./NewThreadDialog";
import { shell } from "../shell";
import { createOptimisticMessage } from "../engine/messages";
import { workspaceInboxPath, workspaceThreadPath } from "../engine/routes";
import type { IShellTransport } from "../transport/types";
import type { IShellState } from "../model/types";

type ShellApi = TypesOf<typeof shell>["api"];
type ShellHandle = { readonly state: IShellState };

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

export const useShellSend = (
  transport: IShellTransport,
  api: ShellApi,
  handle: ShellHandle,
) =>
  React.useCallback(
    (textOverride?: string) => {
      const current = handle.state;
      const text = (textOverride ?? current.composer).trim();
      const snapshot = current.snapshot;
      const me = current.me;
      if (!text || !snapshot || !me || snapshot.thread.readOnly) return;
      const clientMutationId = `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const parts: ISendMessageInput["parts"] = [{ type: "text", text }];
      const optimistic = createOptimisticMessage({
        threadId: snapshot.thread.id,
        clientMutationId,
        parts,
        authorId: me.user.id,
        authorName: me.user.name,
        authorPicture: me.user.picture,
        seq: snapshot.seq + 1,
        now: Date.now(),
      });
      api.setComposer("");
      api.setError(null);
      api.addOptimisticMessage(optimistic);
      void transport
        .sendMessage(snapshot.thread.id, { clientMutationId, parts })
        .catch(error => {
          api.removeMessage(optimistic.id);
          api.setComposer(text);
          api.setError(errorText(error));
        });
    },
    [api, handle, transport],
  );

const afterSandboxCreated = async (
  transport: IShellTransport,
  api: ShellApi,
  workspaceId: string,
  threadId: string | null,
  sandboxId: string,
  linkToThread: boolean,
) => {
  const targetThread = linkToThread ? threadId : null;
  if (targetThread && transport.linkSandboxToThread) {
    await transport.linkSandboxToThread(targetThread, sandboxId);
  }
  api.setHome(await transport.listWorkspace(workspaceId));
  if (targetThread) {
    api.setSnapshot(await transport.getThreadSnapshot(targetThread));
  }
};

export const useShellCreateSandbox = (
  transport: IShellTransport,
  api: ShellApi,
  handle: ShellHandle,
) =>
  React.useCallback(
    async (name: string, linkToThread: boolean) => {
      const workspaceId = handle.state.activeWorkspaceId;
      if (!workspaceId) return "No active workspace";
      if (!transport.createSandbox) return "Workspaces are unavailable";
      try {
        const sandbox = await transport.createSandbox(workspaceId, name);
        await afterSandboxCreated(
          transport,
          api,
          workspaceId,
          handle.state.activeThreadId,
          sandbox.id,
          linkToThread,
        );
        return null;
      } catch (error) {
        return errorText(error);
      }
    },
    [api, handle, transport],
  );

export const useShellLinkSandbox = (
  transport: IShellTransport,
  api: ShellApi,
  handle: ShellHandle,
) =>
  React.useCallback(
    async (sandboxId: string) => {
      const threadId = handle.state.activeThreadId;
      if (!threadId) return "No active thread";
      if (!transport.linkSandboxToThread) return "Workspaces are unavailable";
      try {
        await transport.linkSandboxToThread(threadId, sandboxId);
        api.setSnapshot(await transport.getThreadSnapshot(threadId));
        return null;
      } catch (error) {
        return errorText(error);
      }
    },
    [api, handle, transport],
  );

export const useShellCancelRun = (transport: IShellTransport, api: ShellApi) =>
  React.useCallback(
    (threadId: string, runId: string) => {
      void transport.cancelRun?.(threadId, runId).catch(error => {
        api.setError(errorText(error));
      });
    },
    [api, transport],
  );

export const useShellCreateThread = (
  transport: IShellTransport,
  api: ShellApi,
  handle: ShellHandle,
  navigate?: (path: string) => void,
) =>
  React.useCallback(
    async (input: ICreateThreadFormInput) => {
      const workspaceId = handle.state.activeWorkspaceId;
      if (!workspaceId) return "No active workspace";
      if (!transport.createThread) return "Creating threads is unavailable";
      try {
        const thread = await transport.createThread({
          workspaceId,
          projectId: input.projectId,
          title: input.title,
          sandboxIds: input.sandboxIds,
        });
        api.applyWorkspaceEvent({ type: "thread.updated", thread });
        api.closeNewThread();
        if (navigate) navigate(workspaceThreadPath(workspaceId, thread.id));
        else api.openThread(thread.id);
        return null;
      } catch (error) {
        return errorText(error);
      }
    },
    [api, handle, navigate, transport],
  );

export const useShellCreateWorkspace = (
  transport: IShellTransport,
  api: ShellApi,
  navigate?: (path: string) => void,
) =>
  React.useCallback(
    async (name: string): Promise<string | null> => {
      if (!transport.createWorkspace)
        return "Creating workspaces is unavailable";
      try {
        const workspace = await transport.createWorkspace({ name });
        const me = await transport.getMe();
        api.setMe(me);
        if (navigate) navigate(workspaceInboxPath(workspace.id));
        else api.selectWorkspace(workspace.id);
        return null;
      } catch (error) {
        return errorText(error);
      }
    },
    [api, navigate, transport],
  );

export type IInviteSubmitResult = { error?: string; inviteUrl?: string };

export const useShellInvite = (
  transport: IShellTransport,
  handle: ShellHandle,
) =>
  React.useCallback(async (): Promise<IInviteSubmitResult> => {
    const thread = handle.state.snapshot?.thread;
    if (!thread) return { error: "No active thread" };
    if (!transport.inviteToThread)
      return { error: "Invites are not available" };
    try {
      const invite = await transport.inviteToThread({
        threadId: thread.id,
        role: "member",
      });
      return invite.acceptUrl
        ? { inviteUrl: invite.acceptUrl }
        : { error: "Invite created without a link" };
    } catch (error) {
      return { error: errorText(error) };
    }
  }, [handle, transport]);

export const useShellSignOut = (transport: IShellTransport, api: ShellApi) =>
  React.useCallback(async () => {
    try {
      await transport.signOut();
    } finally {
      api.setSignedOut();
    }
  }, [api, transport]);

export const useContextPanelToggle = (api: ShellApi) =>
  React.useCallback(() => {
    const compact =
      typeof globalThis.matchMedia === "function" &&
      globalThis.matchMedia("(max-width: 1080px)").matches;
    if (compact) api.toggleContext();
    else api.toggleContextCollapsed();
  }, [api]);
