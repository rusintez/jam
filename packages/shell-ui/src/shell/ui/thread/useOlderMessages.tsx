import * as React from "react";
import type {
  IThreadMessage,
  IThreadMessagePage,
  IThreadSnapshot,
} from "@uikit/shell-api/contracts";
import { mergeThreadMessages } from "../../engine/timeline";
import type { IShellTransport } from "../../transport/types";

const OLDER_PAGE_SIZE = 50;

type IOlderState = {
  messages: IThreadMessage[];
  nextBefore: number | null;
  loading: boolean;
  error: string;
};

type ISetOlderState = React.Dispatch<React.SetStateAction<IOlderState>>;

const applyOlderPage = (
  current: IOlderState,
  page: IThreadMessagePage,
): IOlderState => ({
  messages:
    page.messages.length > 0
      ? mergeThreadMessages(current.messages, page.messages)
      : current.messages,
  nextBefore: page.nextBefore,
  loading: false,
  error: "",
});

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load earlier messages";

const useLoadOlder = (input: {
  threadId: string;
  transport: IShellTransport | undefined;
  before: number | null;
  captureAnchor: () => void;
  setState: ISetOlderState;
}) => {
  const { threadId, transport, before, captureAnchor, setState } = input;
  const loadingRef = React.useRef(false);
  return React.useCallback(() => {
    if (loadingRef.current || before === null || !transport?.getThreadMessages)
      return;
    loadingRef.current = true;
    setState(current => ({ ...current, loading: true, error: "" }));
    void transport
      .getThreadMessages(threadId, { before, limit: OLDER_PAGE_SIZE })
      .then(page => {
        if (page.messages.length > 0) captureAnchor();
        setState(current => applyOlderPage(current, page));
      })
      .catch(error => {
        setState(current => ({
          ...current,
          loading: false,
          error: errorText(error),
        }));
      })
      .finally(() => {
        loadingRef.current = false;
      });
  }, [before, captureAnchor, setState, threadId, transport]);
};

export const useOlderMessages = (
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
  captureAnchor: () => void,
) => {
  const [state, setState] = React.useState<IOlderState>(() => ({
    messages: [],
    nextBefore: snapshot.messagePage?.nextBefore ?? null,
    loading: false,
    error: "",
  }));
  const loadOlder = useLoadOlder({
    threadId: snapshot.thread.id,
    transport,
    before: state.nextBefore,
    captureAnchor,
    setState,
  });
  return { ...state, loadOlder };
};
