import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";

const contentLabel = (action: IAgentAction) => {
  if (action.type === "add_sticky")
    return `Add sticky “${action.text.slice(0, 60)}”`;
  if (action.type === "add_shape")
    return `Add ${action.kind}${action.text ? ` “${action.text.slice(0, 50)}”` : ""}`;
  if (action.type === "add_text")
    return `Add text “${action.text.slice(0, 50)}”`;
  if (action.type === "add_code_block")
    return `Add ${action.language ?? "plain"} code block`;
  return null;
};

const layoutLabel = (action: IAgentAction) => {
  if (action.type === "resize_object") return `Resize ${action.objectId}`;
  if (action.type === "duplicate_object") return `Duplicate ${action.objectId}`;
  if (action.type === "group_objects")
    return `Group ${action.objectIds.length} objects`;
  if (action.type === "ungroup_objects")
    return `Ungroup ${action.objectIds.length} objects`;
  if (action.type === "reorder_object")
    return `Move ${action.objectId} ${action.direction}`;
  return null;
};

const edgeLabel = (action: IAgentAction) => {
  if (action.type === "add_connector")
    return `Connect ${action.fromId} → ${action.toId}`;
  if (action.type === "update_connector")
    return `Update edge ${action.connectorId}`;
  if (action.type === "delete_connector")
    return `Delete edge ${action.connectorId}`;
  return null;
};

const styleLabel = (action: IAgentAction) => {
  if (action.type === "set_style")
    return `Style ${action.objectIds.length} object${action.objectIds.length === 1 ? "" : "s"}`;
  if (action.type === "set_title") return `Rename board to “${action.title}”`;
  if (action.type === "add_comment")
    return `Comment “${action.body.slice(0, 50)}”`;
  return null;
};

const editLabel = (action: IAgentAction) => {
  if (action.type === "move_object") return `Move ${action.objectId}`;
  if (action.type === "update_text") return `Update ${action.objectId}`;
  if (action.type === "delete_object") return `Delete ${action.objectId}`;
  return null;
};

const imageLabel = (action: IAgentAction) =>
  action.type === "add_image"
    ? `Add image${action.alt ? ` “${action.alt}”` : ""}`
    : null;

const actionLabel = (action: IAgentAction) =>
  contentLabel(action) ??
  imageLabel(action) ??
  layoutLabel(action) ??
  edgeLabel(action) ??
  styleLabel(action) ??
  editLabel(action) ??
  action.type;

export const FALLBACK_SUGGESTIONS = [
  "Summarize this board",
  "Find gaps in this plan",
  "Group related notes",
  "Turn this into a checklist",
];

export function SuggestionBar({
  suggestions,
  disabled,
  onPick,
}: {
  suggestions: string[];
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  if (disabled || !suggestions.length) return null;
  return (
    <div
      className="board-agent-suggestions"
      aria-label="Suggested prompts"
      aria-live="polite"
    >
      {suggestions.slice(0, 3).map(suggestion => (
        <button
          key={suggestion}
          type="button"
          className="board-agent-suggestion"
          onClick={() => onPick(suggestion)}
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
}

export function AgentIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
      <path d="M19 3v4M21 5h-4M5 17v3M6.5 18.5h-3" />
    </svg>
  );
}

export function Proposals({
  actions,
  applied,
}: {
  actions: IAgentAction[];
  applied: boolean;
}) {
  if (!actions.length) return null;
  return (
    <div className="board-agent-proposal">
      <span className="board-agent-proposal-title">
        {applied
          ? "Applied"
          : `${actions.length} board edit${actions.length === 1 ? "" : "s"}`}
      </span>
      <ul>
        {actions.map((action, index) => (
          <li key={`${action.type}-${index}`}>{actionLabel(action)}</li>
        ))}
      </ul>
    </div>
  );
}
