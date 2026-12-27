import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { ISendMessageInput } from "@uikit/shell-api/contracts";
import type { ICreateThreadFormInput } from "./NewThreadDialog";
import { shell } from "../shell";
import { createOptimisticMessage } from "../engine/messages";
import { composerMessageParts } from "../engine/composer-mentions";
import { accountInboxPath, accountThreadPath } from "../engine/routes";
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
      const raw = textOverride ?? current.composer;
      const parts: ISendMessageInput["parts"] =
        textOverride !== undefined
          ? textOverride.trim()
            ? [{ type: "text", text: textOverride.trim() }]
            : []
          : composerMessageParts(raw);
      const snapshot = current.snapshot;
      const me = current.me;
      if (parts.length === 0 || !snapshot || !me || snapshot.thread.readOnly)
        return;
      const clientMutationId = `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
          api.restoreComposerDraft(
            snapshot.thread.workspaceId,
            snapshot.thread.id,
            raw,
          );
          api.setError(errorText(error));
        });
    },
    [api, handle, transport],
  );

const afterSandboxCreated = async (
  transport: IShellTransport,
  api: ShellApi,
  accountId: string,
  threadId: string | null,
  sandboxId: string,
  linkToThread: boolean,
) => {
  const targetThread = linkToThread ? threadId : null;
  if (targetThread && transport.linkSandboxToThread) {
    await transport.linkSandboxToThread(targetThread, sandboxId);
  }
  api.setHome(await transport.listWorkspace(accountId));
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
      const accountId = handle.state.activeAccountId;
      if (!accountId) return "No active account";
      if (!transport.createSandbox) return "Workspaces are unavailable";
      try {
        const sandbox = await transport.createSandbox(accountId, name);
        await afterSandboxCreated(
          transport,
          api,
          accountId,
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
      const accountId = handle.state.activeAccountId;
      if (!accountId) return "No active account";
      if (!transport.createThread) return "Creating threads is unavailable";
      const purpose = handle.state.newThreadPurpose;
      try {
        const thread = await transport.createThread({
          workspaceId: accountId,
          projectId: input.projectId,
          title: input.title,
          sandboxIds: input.sandboxIds,
        });
        api.applyAccountEvent({ type: "thread.updated", thread });
        api.closeNewThread();
        if (purpose === "invite") {
          const invite = { id: thread.id, title: thread.title };
          if (navigate) {
            api.queueThreadIntent({ threadId: thread.id, invite });
            navigate(accountThreadPath(accountId, thread.id));
          } else {
            api.openThread(thread.id);
            api.openInvite(invite);
          }
        } else if (navigate) {
          api.requestComposerFocus(thread.id);
          navigate(accountThreadPath(accountId, thread.id));
        } else {
          api.openThread(thread.id);
          api.requestComposerFocus(thread.id);
        }
        return null;
      } catch (error) {
        return errorText(error);
      }
    },
    [api, handle, navigate, transport],
  );

export const useShellCreateAccount = (
  transport: IShellTransport,
  api: ShellApi,
  navigate?: (path: string) => void,
) =>
  React.useCallback(
    async (name: string): Promise<string | null> => {
      if (!transport.createWorkspace) return "Creating accounts is unavailable";
      try {
        const account = await transport.createWorkspace({ name });
        const me = await transport.getMe();
        api.setMe(me);
        if (navigate) navigate(accountInboxPath(account.id));
        else api.selectAccount(account.id);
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
  api: ShellApi,
  handle: ShellHandle,
) =>
  React.useCallback(
    async (threadId?: string): Promise<IInviteSubmitResult> => {
      const targetId = threadId ?? handle.state.snapshot?.thread.id;
      if (!targetId) return { error: "No active thread" };
      if (!transport.inviteToThread)
        return { error: "Invites are not available" };
      try {
        const invite = await transport.inviteToThread({
          threadId: targetId,
          role: "member",
        });
        api.applyAccountEvent({
          type: "invite.created",
          inviteId: invite.id,
          threadId: invite.threadId,
          kind: invite.kind,
          expiresAt: invite.expiresAt,
        });
        return invite.acceptUrl
          ? { inviteUrl: invite.acceptUrl }
          : { error: "Invite created without a link" };
      } catch (error) {
        return { error: errorText(error) };
      }
    },
    [api, handle, transport],
  );

export const useShellSignOut = (transport: IShellTransport, api: ShellApi) =>
  React.useCallback(async () => {
    try {
      await transport.signOut();
    } finally {
      api.setSignedOut();
    }
  }, [api, transport]);
