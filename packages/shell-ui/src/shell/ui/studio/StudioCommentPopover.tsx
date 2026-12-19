import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { XIcon } from "lucide-react";
import {
  commentPinPosition,
  commentPopoverPlacement,
  type ICommentDraft,
  type IPreviewMetrics,
} from "../../engine/studio-comments";
import {
  AgentSendCheckbox,
  AgentSendTag,
  useAutoSendBreezy,
  useCommentText,
} from "./StudioCommentComposer";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not add comment";

type IDraftForm = {
  body: string;
  setBody: (value: string) => void;
  busy: boolean;
  error: string;
  submit: () => Promise<void>;
  cancel: () => void;
};

const useDraftSubmit = (
  onSubmit: (body: string, sendToAgent: boolean) => Promise<void>,
  onCancel: () => void,
  autoSend: boolean,
): IDraftForm => {
  const { body, edit: setBody, clear } = useCommentText("new");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);

  const submit = async () => {
    if (!body.trim() || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim(), autoSend);
      clear();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const cancel = () => {
    if (busy) return;
    clear();
    onCancel();
  };
  return { body, setBody, busy, error, submit, cancel };
};

const usePopoverPosition = (
  stageRef: React.RefObject<HTMLDivElement | null>,
  draft: ICommentDraft,
  metrics: IPreviewMetrics | null,
) => {
  const popoverRef = React.useRef<HTMLFormElement>(null);
  const [position, setPosition] = React.useState<{
    left: number;
    top: number;
  } | null>(null);

  React.useLayoutEffect(() => {
    const place = () => {
      const stage = stageRef.current;
      const popover = popoverRef.current;
      if (!stage || !popover) return;
      const stageRect = stage.getBoundingClientRect();
      const popRect = popover.getBoundingClientRect();
      const pin = commentPinPosition(draft.anchor, metrics) ?? {
        left: draft.viewport.x,
        top: draft.viewport.y,
      };
      setPosition(
        commentPopoverPlacement({
          point: {
            x: (Math.min(100, Math.max(0, pin.left)) / 100) * stageRect.width,
            y: (Math.min(100, Math.max(0, pin.top)) / 100) * stageRect.height,
          },
          stage: { width: stageRect.width, height: stageRect.height },
          popover: { width: popRect.width, height: popRect.height },
          topInset: metrics?.topInset,
        }),
      );
    };
    place();
    if (!stageRef.current || !popoverRef.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(stageRef.current);
    observer.observe(popoverRef.current);
    return () => observer.disconnect();
  }, [draft, metrics, stageRef]);

  return { popoverRef, position };
};

function PopoverHeader({
  busy,
  onCancel,
}: {
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <header className="shell-studio-comment-popover-head">
      <strong>New comment</strong>
      <button
        type="button"
        aria-label="Cancel comment"
        disabled={busy}
        onClick={onCancel}
      >
        <XIcon size={13} aria-hidden="true" />
      </button>
    </header>
  );
}

function PopoverFields({
  form,
  autoSend,
  onAutoSend,
}: {
  form: IDraftForm;
  autoSend: boolean;
  onAutoSend: (enabled: boolean) => void;
}) {
  return (
    <>
      <AgentSendTag autoSend={autoSend} body={form.body} />
      <Textarea
        aria-label="New artifact comment"
        placeholder="What should change here?"
        rows={2}
        autoFocus
        value={form.body}
        onChange={event => form.setBody(event.currentTarget.value)}
      />
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-studio-comment-popover-footer">
        <AgentSendCheckbox autoSend={autoSend} onAutoSend={onAutoSend} />
        <div className="shell-studio-comment-popover-actions">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={form.busy}
            onClick={form.cancel}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            variant="default"
            disabled={form.busy || !form.body.trim()}
          >
            {form.busy ? "Sending…" : "Comment"}
          </Button>
        </div>
      </div>
    </>
  );
}

function DraftTarget({ draft }: { draft: ICommentDraft }) {
  const { text } = React.use(draft.target);
  return text ? (
    <blockquote
      className="shell-studio-comment-target"
      aria-label="Selected text"
      title={text}
    >
      {text}
    </blockquote>
  ) : (
    <span className="shell-studio-comment-target">
      No text selected. Describe what you mean in your comment.
    </span>
  );
}

export function StudioCommentPopover({
  draft,
  metrics,
  stageRef,
  onSubmit,
  onCancel,
}: {
  draft: ICommentDraft;
  metrics: IPreviewMetrics | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onSubmit: (body: string, sendToAgent: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const { popoverRef, position } = usePopoverPosition(stageRef, draft, metrics);
  const { autoSend, setAutoSend } = useAutoSendBreezy();
  const form = useDraftSubmit(onSubmit, onCancel, autoSend);
  return (
    <form
      ref={popoverRef}
      className="shell-studio-comment-popover"
      data-studio-comment-surface=""
      style={position ?? { left: 0, top: 0 }}
      aria-label="New comment"
      onSubmit={event => {
        event.preventDefault();
        void form.submit();
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          form.cancel();
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void form.submit();
        }
      }}
    >
      <PopoverHeader busy={form.busy} onCancel={form.cancel} />
      <React.Suspense fallback={null}>
        <DraftTarget draft={draft} />
      </React.Suspense>
      <PopoverFields form={form} autoSend={autoSend} onAutoSend={setAutoSend} />
    </form>
  );
}
