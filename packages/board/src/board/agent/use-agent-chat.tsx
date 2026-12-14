import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";
import { timeoutSignal } from "../abort";
import { askAgent, markApplied, readError } from "./api";
import type { AgentAttachment, AgentMessage } from "./types";

async function abortAgent(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/abort`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not stop agent"));
  }
}

async function steerAgent(docId: string, message: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/steer`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not steer agent"));
  }
}

export function useAgentControls(
  docId: string | undefined,
  busy: boolean,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const stopping = React.useRef(false);
  const stop = async () => {
    if (!docId || !busy || stopping.current) return;
    stopping.current = true;
    setError("");
    try {
      await abortAgent(docId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not stop agent",
      );
    } finally {
      stopping.current = false;
    }
  };

  const steering = React.useRef(false);
  const steer = async (text: string) => {
    if (!docId || !text.trim() || !busy || steering.current) return;
    steering.current = true;
    const message = text.trim();
    setMessages(current => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "user",
        text: message,
        actions: [],
        createdAt: Date.now(),
      },
    ]);
    try {
      await steerAgent(docId, message);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not steer agent",
      );
    } finally {
      steering.current = false;
    }
  };

  return { stop, steer };
}

export function useAgentChat(
  docId: string | undefined,
  context: string,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
  onApply: (actions: IAgentAction[]) => void,
) {
  const [busy, setBusy] = React.useState(false);
  const [startedAt, setStartedAt] = React.useState(0);
  const [applied, setApplied] = React.useState<Set<string>>(new Set());
  const sending = React.useRef(false);

  const send = async (text: string, attachments: AgentAttachment[] = []) => {
    if (!docId || sending.current) return;
    if (!text.trim() && !attachments.length) return;
    sending.current = true;
    setBusy(true);
    setStartedAt(Date.now());
    setError("");
    const user: AgentMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: text.trim(),
      actions: [],
      attachments,
      createdAt: Date.now(),
    };
    setMessages(current => [...current, user]);
    try {
      const reply = await askAgent(docId, text.trim(), context, attachments);
      setMessages(current => [...current, reply]);
      onApply(reply.actions);
      setApplied(current => new Set(current).add(reply.id));
      void markApplied(docId, reply.id);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Agent request failed",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return { busy, startedAt, applied, setApplied, send };
}
