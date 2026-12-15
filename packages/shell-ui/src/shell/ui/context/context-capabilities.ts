import type { ICapabilities, IThreadSummary } from "@uikit/shell-api/contracts";

export const canLinkResourceUiStub = (
  capabilities: ICapabilities,
  thread: Pick<IThreadSummary, "kind" | "readOnly">,
) =>
  capabilities.principal &&
  capabilities.linkResources &&
  thread.kind === "thread" &&
  !thread.readOnly;
