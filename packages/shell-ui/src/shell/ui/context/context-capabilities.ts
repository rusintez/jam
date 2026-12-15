import type { IThreadSummary } from "@uikit/shell-api/contracts";

export const canLinkResourceUiStub = (
  isPrincipal: boolean,
  thread: Pick<IThreadSummary, "kind" | "readOnly">,
) => isPrincipal && thread.kind === "thread" && !thread.readOnly;
