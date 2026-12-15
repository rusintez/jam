import * as React from "react";
import { splitInline } from "../../chat-format";
import { copyText } from "../../clipboard";

export function inlineParts(text: string) {
  return splitInline(text).map((part, index) => {
    if (part.kind === "bold") {
      return <strong key={index}>{part.text}</strong>;
    }
    if (part.kind === "code") {
      return <code key={index}>{part.text}</code>;
    }
    if (part.kind === "link") {
      return (
        <a
          key={index}
          href={part.text}
          target="_blank"
          rel="noopener noreferrer"
        >
          {part.text}
        </a>
      );
    }
    return <React.Fragment key={index}>{part.text}</React.Fragment>;
  });
}

export function LinkedText({ text }: { text: string }) {
  const readable = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*]\s+/gm, "• ")
    .replace(/^\d+\.\s+/gm, "• ");
  return <p>{inlineParts(readable)}</p>;
}

export function CopyMessageButton({ text }: { text: string }) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const resetTimer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    },
    [],
  );
  const copy = async () => {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch {
      ok = false;
    }
    setState(ok ? "copied" : "failed");
    if (resetTimer.current !== null) {
      window.clearTimeout(resetTimer.current);
    }
    resetTimer.current = window.setTimeout(() => {
      resetTimer.current = null;
      setState("idle");
    }, 1_200);
  };
  const label =
    state === "copied"
      ? "Message copied"
      : state === "failed"
        ? "Copy failed"
        : "Copy message";
  return (
    <button
      type="button"
      className="board-agent-copy"
      aria-label={label}
      data-copied={state === "copied" ? "" : undefined}
      data-failed={state === "failed" ? "" : undefined}
      onClick={() => void copy()}
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Failed" : "Copy"}
    </button>
  );
}
