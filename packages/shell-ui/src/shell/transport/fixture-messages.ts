import type { IThreadMessage } from "@uikit/shell-api/contracts";
import { T } from "./fixture-seed";

export const userMessage = (
  id: string,
  messageThreadId: string,
  seq: number,
  text: string,
  authorName = "Avery Quinn",
  authorId = "u-principal",
): IThreadMessage => ({
  id,
  threadId: messageThreadId,
  seq,
  authorKind: "user",
  authorId,
  authorName,
  parts: [{ type: "text", text }],
  createdAt: T + seq * 1_000,
});

export const agentMessage = (
  id: string,
  messageThreadId: string,
  seq: number,
  parts: IThreadMessage["parts"],
  runId: string,
): IThreadMessage => ({
  id,
  threadId: messageThreadId,
  seq,
  authorKind: "agent",
  authorId: "agent-astra",
  authorName: "Astra",
  parts,
  runId,
  createdAt: T + seq * 1_000,
});

export const launchMessages: IThreadMessage[] = [
  userMessage(
    "m-launch-1",
    "t-launch",
    1,
    "Let's plan the launch. I attached the jam board and Gmail — please draft a checklist with owners.",
  ),
  agentMessage(
    "m-launch-2",
    "t-launch",
    2,
    [
      {
        type: "thought",
        text: "Break the launch into owners and dates.",
        status: "done",
      },
      {
        type: "tool",
        callId: "tool-jam-1",
        name: "jam.read_board",
        status: "done",
        input: '{"board":"launch"}',
        output: "3 sections, 8 sticky notes",
      },
      {
        type: "markdown",
        markdown:
          "## Launch checklist\n\n- **Positioning** — Avery, Tue\n- **Demo flow** — Jordan, Wed\n- **Announcement** — Astra, Thu",
      },
      {
        type: "artifact",
        id: "art-launch-board",
        kind: "jam_board",
        title: "Launch jam board",
      },
    ],
    "run-launch-1",
  ),
  userMessage(
    "m-launch-3",
    "t-launch",
    3,
    "Great. Can we share this thread with Jordan?",
    "Avery Quinn",
  ),
];

export const researchMessages: IThreadMessage[] = [
  userMessage(
    "m-research-1",
    "t-research",
    1,
    "Summarize the three customer interviews from this morning.",
  ),
  agentMessage(
    "m-research-2",
    "t-research",
    2,
    [
      {
        type: "markdown",
        markdown:
          "### Top friction\n\n1. Onboarding takes too long\n2. Inviting teammates is unclear\n3. First value arrives late",
      },
    ],
    "run-research-1",
  ),
];

export const whatsappMessages: IThreadMessage[] = [
  {
    id: "m-wa-1",
    threadId: "t-whatsapp",
    seq: 1,
    authorKind: "imported",
    authorId: null,
    authorName: "Sofia (WhatsApp)",
    parts: [{ type: "text", text: "Can we keep the design sync notes here?" }],
    createdAt: T - 2_000,
  },
  {
    id: "m-wa-2",
    threadId: "t-whatsapp",
    seq: 2,
    authorKind: "imported",
    authorId: null,
    authorName: "Marco (WhatsApp)",
    parts: [
      {
        type: "text",
        text: "Yes — read-only web thread is perfect for context.",
      },
    ],
    createdAt: T - 1_000,
  },
];

export const privateMessages: IThreadMessage[] = [
  userMessage(
    "m-private-1",
    "t-private",
    1,
    "Remember to follow up with Jordan.",
  ),
];

export const personalMessages: IThreadMessage[] = [
  userMessage("m-personal-1", "t-personal", 1, "Ideas for the weekend."),
];

export const cosMessages: IThreadMessage[] = [
  agentMessage(
    "m-cos-1",
    "t-cos",
    1,
    [
      {
        type: "text",
        text: "Your inbox is current. Two threads need a reply, and the launch plan has a fresh artifact.",
      },
    ],
    "run-cos-1",
  ),
];
