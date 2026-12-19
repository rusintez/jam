import * as React from "react";
import type { IThreadSnapshot } from "@uikit/shell-api/contracts";
import { visibleInboxReply } from "../../engine/inbox";
import { useShellView } from "../shell-view-context";
import { acknowledgeInbox } from "../inbox-actions";
import { atTimelineEnd } from "./useTimelineScroll";

export const useInboxRead = (
  snapshot: IThreadSnapshot,
  scrollerRef: React.RefObject<HTMLDivElement | null>,
) => {
  const { state, api, transport } = useShellView();
  const threadId = snapshot.thread.id;
  const through = visibleInboxReply(state.home, snapshot);
  React.useEffect(() => {
    const scroller = scrollerRef.current;
    if (through === null || !scroller) return;
    const acknowledge = () => {
      if (document.hidden || !atTimelineEnd(scroller)) return;
      acknowledgeInbox(api, transport, threadId, through);
    };
    acknowledge();
    scroller.addEventListener("scroll", acknowledge);
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      scroller.removeEventListener("scroll", acknowledge);
      document.removeEventListener("visibilitychange", acknowledge);
    };
  }, [api, scrollerRef, threadId, through, transport]);
};
