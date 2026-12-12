import * as React from "react";
import { attachmentUrl } from "./api";
import type { AgentAttachment } from "./types";

export function AttachmentChips({
  docId,
  attachments,
  onRemove,
}: {
  docId?: string;
  attachments: AgentAttachment[];
  onRemove?: (id: string) => void;
}) {
  if (!attachments.length) return null;
  return (
    <div className="board-agent-attachments">
      {attachments.map(attachment => {
        const href = attachmentUrl(docId, attachment.id);
        return (
          <span className="board-agent-attachment" key={attachment.id}>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {attachment.mime.startsWith("image/") ? (
                  <img src={href} alt={attachment.name} />
                ) : null}
                {attachment.name}
              </a>
            ) : (
              attachment.name
            )}
            {onRemove ? (
              <button
                type="button"
                aria-label={`Remove ${attachment.name}`}
                onClick={() => onRemove(attachment.id)}
              >
                ×
              </button>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}
