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

const useDraftSubmit = (
  onSubmit: (body: string) => Promise<void>,
  onCancel: () => void,
): IDraftForm => {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);

  const submit = async () => {
    if (!body.trim() || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim());
      setBody("");
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const cancel = () => {
    if (!busy) onCancel();
  };
  return { body, setBody, busy, error, submit, cancel };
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

function PopoverFields({ form }: { form: IDraftForm }) {
  return (
    <>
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
    </>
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
  onSubmit: (body: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { popoverRef, position } = usePopoverPosition(stageRef, draft, metrics);
  const form = useDraftSubmit(onSubmit, onCancel);
  return (
    <form
      ref={popoverRef}
      className="shell-studio-comment-popover"
      style={
        position
          ? { left: position.left, top: position.top }
          : { visibility: "hidden" }
      }
      aria-label="New comment"
      onSubmit={event => {
        event.preventDefault();
        void form.submit();
      }}
      onKeyDown={event => {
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
      <PopoverFields form={form} />
    </form>
  );
}
