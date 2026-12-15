import type { BoardUser, IBoardPresenceUser } from "../../app-types";

export type ActionsProps = {
  readOnly: boolean;
  canShare: boolean;
  commentCount: number;
  commentUnread: number;
  commentsOpen: boolean;
  canComment: boolean;
  historyOpen: boolean;
  canHistory: boolean;
  agentOpen: boolean;
  canAgent: boolean;
  onToggleComments: () => void;
  onToggleHistory: () => void;
  onToggleAgent: () => void;
  onShare: () => void;
};

export type DocumentStatusProps = ActionsProps & {
  title: string;
  users: IBoardPresenceUser[];
  user?: BoardUser | null;
  signInHref: string;
  onTitleChange: (title: string) => void;
};
