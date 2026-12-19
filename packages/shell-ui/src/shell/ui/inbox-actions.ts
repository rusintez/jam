import type { IInboxRow, IWorkspaceHome } from "@uikit/shell-api/contracts";
import { inboxUnread } from "../engine/inbox";
import type { IShellTransport } from "../transport/types";
import type { IShellViewApi } from "./shell-view-context";

type IReadApi = Pick<IShellViewApi, "markInboxRead">;
type IReadTransport = Pick<IShellTransport, "markInboxRead">;

export const acknowledgeInbox = (
  api: IReadApi,
  transport: IReadTransport,
  threadId: string,
  through: number,
) => {
  api.markInboxRead(threadId, through);
  void transport.markInboxRead?.(threadId, through).catch(() => {
    // Keep the local read state if the device goes offline.
  });
};

export const openInboxRow = (
  api: IReadApi & Pick<IShellViewApi, "openThread">,
  transport: IReadTransport,
  home: IWorkspaceHome,
  row: IInboxRow,
) => {
  if (inboxUnread(home, row)) {
    acknowledgeInbox(api, transport, row.threadId, row.lastMessageAt);
  }
  api.openThread(row.threadId);
};
