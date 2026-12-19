import * as React from "react";
import { commentMentionsAgent } from "@uikit/shell-api/contracts";
import {
  readAutoSendAgent,
  writeAutoSendAgent,
} from "../../engine/studio-comments";

// Keep unfinished text in this Studio session only. An outside tap hides the
// editor, while Cancel and a successful send discard its text.
export const StudioDrafts = React.createContext<{
  drafts: Map<string, string>;
  versionId: string | undefined;
} | null>(null);

export const useCommentText = (target: string) => {
  const context = React.useContext(StudioDrafts);
  const drafts = context?.drafts;
  const key = JSON.stringify([context?.versionId, target]);
  const [body, setBody] = React.useState(() => drafts?.get(key) ?? "");
  const edit = (text: string) => {
    setBody(text);
    if (text) drafts?.set(key, text);
    else drafts?.delete(key);
  };
  const clear = () => {
    if (drafts?.get(key) === body) drafts.delete(key);
    setBody("");
  };
  return { body, edit, clear };
};

export const useAutoSendBreezy = () => {
  const [autoSend, setAutoSendState] = React.useState(readAutoSendAgent);
  const setAutoSend = (enabled: boolean) => {
    setAutoSendState(enabled);
    writeAutoSendAgent(enabled);
  };
  return { autoSend, setAutoSend };
};

export function AgentSendCheckbox({
  autoSend,
  onAutoSend,
}: {
  autoSend: boolean;
  onAutoSend: (enabled: boolean) => void;
}) {
  return (
    <label
      className="shell-studio-comment-agent-toggle"
      title="Automatically tag @Breezy and ask the agent to work on this comment"
    >
      <input
        type="checkbox"
        checked={autoSend}
        onChange={event => onAutoSend(event.currentTarget.checked)}
      />
      <span>Send to Breezy</span>
    </label>
  );
}

export function AgentSendTag({
  autoSend,
  body,
}: {
  autoSend: boolean;
  body: string;
}) {
  if (!autoSend || commentMentionsAgent(body)) return null;
  return <span className="shell-studio-comment-agent-chip">@Breezy</span>;
}
