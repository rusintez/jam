import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import { CheckIcon, LinkIcon } from "lucide-react";
import { shell } from "../../shell";
import { threadPermalink } from "../../engine/routes";
import { copyText } from "../../engine/clipboard";

type ShellState = StateOf<typeof shell, "root">;

export function ThreadActions({ state }: { state: ShellState }) {
  const [copied, setCopied] = React.useState(false);
  const thread = state.snapshot?.thread;
  const copy = React.useCallback(() => {
    if (!thread) return;
    const url = threadPermalink(
      globalThis.location?.origin ?? "",
      thread.workspaceId,
      thread.id,
    );
    void copyText(url).then(ok => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }, [thread]);
  if (!thread) return null;
  const label = copied ? "Thread link copied" : "Copy thread link";
  return (
    <Button
      className="shell-header-icon-button"
      aria-label={label}
      title={label}
      onClick={copy}
    >
      {copied ? (
        <CheckIcon size={14} aria-hidden="true" />
      ) : (
        <LinkIcon size={14} aria-hidden="true" />
      )}
    </Button>
  );
}
