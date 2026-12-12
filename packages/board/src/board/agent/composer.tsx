import * as React from "react";
import { uploadAttachment } from "./api";
import { AttachmentChips } from "./attachments";
import type { AgentAttachment } from "./types";

function useAttachmentUpload(
  docId: string | undefined,
  count: number,
  setAttachments: React.Dispatch<React.SetStateAction<AgentAttachment[]>>,
  onError: (message: string) => void,
) {
  const [uploading, setUploading] = React.useState(false);
  const uploadingRef = React.useRef(false);
  const addFiles = async (files: FileList | null) => {
    if (!docId || !files?.length || uploadingRef.current) return;
    const remaining = Math.max(0, 5 - count);
    if (!remaining) {
      onError("You can attach up to 5 files.");
      return;
    }
    uploadingRef.current = true;
    onError("");
    setUploading(true);
    try {
      const uploaded = await Promise.all(
        [...files]
          .slice(0, remaining)
          .map(file => uploadAttachment(docId, file)),
      );
      setAttachments(current => [
        ...current,
        ...uploaded.map(result => result.attachment),
      ]);
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Could not upload attachment",
      );
    } finally {
      uploadingRef.current = false;
      setUploading(false);
    }
  };
  return { uploading, addFiles };
}

function useComposer(
  docId: string | undefined,
  busy: boolean,
  onSend: (text: string, attachments: AgentAttachment[]) => Promise<void>,
  onSteer: (text: string) => Promise<void>,
  onError: (message: string) => void,
) {
  const [draft, setDraft] = React.useState("");
  const [attachments, setAttachments] = React.useState<AgentAttachment[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { uploading, addFiles } = useAttachmentUpload(
    docId,
    attachments.length,
    setAttachments,
    onError,
  );
  const submit = () => {
    const text = draft.trim();
    if ((!text && !attachments.length) || uploading) return;
    if (busy && !text) return;
    setDraft("");
    if (busy) {
      void onSteer(text);
      return;
    }
    const files = attachments;
    setAttachments([]);
    void onSend(text, files);
  };
  return {
    draft,
    setDraft,
    attachments,
    setAttachments,
    uploading,
    inputRef,
    addFiles,
    submit,
  };
}

function ComposerActions({
  inputRef,
  uploading,
  busy,
  hasContent,
  onFiles,
  onPick,
  onSubmit,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  uploading: boolean;
  busy: boolean;
  hasContent: boolean;
  onFiles: (files: FileList | null) => void;
  onPick: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="board-agent-composer-actions">
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={event => {
          onFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <button type="button" disabled={uploading || busy} onClick={onPick}>
        {uploading ? "Uploading…" : "+ File"}
      </button>
      <button
        type="button"
        disabled={!hasContent || uploading}
        onClick={onSubmit}
      >
        {busy ? "Steer" : "Send"}
      </button>
    </div>
  );
}

function ComposerTextarea({
  draft,
  setDraft,
  submit,
  onFiles,
}: {
  draft: string;
  setDraft: (value: string) => void;
  submit: () => void;
  onFiles: (files: FileList) => void;
}) {
  return (
    <textarea
      value={draft}
      onChange={event => setDraft(event.target.value)}
      placeholder="Ask about the board, or describe a change…"
      rows={3}
      maxLength={32_000}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          submit();
        }
      }}
      onPaste={event => {
        if (event.clipboardData.files.length) {
          event.preventDefault();
          onFiles(event.clipboardData.files);
        }
      }}
    />
  );
}

function ComposerAttachments({
  docId,
  attachments,
  setAttachments,
}: {
  docId?: string;
  attachments: AgentAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<AgentAttachment[]>>;
}) {
  return (
    <AttachmentChips
      docId={docId}
      attachments={attachments}
      onRemove={id =>
        setAttachments(current => current.filter(item => item.id !== id))
      }
    />
  );
}

export function AgentComposer({
  busy,
  docId,
  onSend,
  onSteer,
  onError,
}: {
  busy: boolean;
  docId?: string;
  onSend: (text: string, attachments: AgentAttachment[]) => Promise<void>;
  onSteer: (text: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const {
    draft,
    setDraft,
    attachments,
    setAttachments,
    uploading,
    inputRef,
    addFiles,
    submit,
  } = useComposer(docId, busy, onSend, onSteer, onError);
  return (
    <form className="board-agent-composer">
      <ComposerAttachments
        docId={docId}
        attachments={attachments}
        setAttachments={setAttachments}
      />
      <ComposerTextarea
        draft={draft}
        setDraft={setDraft}
        submit={submit}
        onFiles={files => void addFiles(files)}
      />
      <ComposerActions
        inputRef={inputRef}
        uploading={uploading}
        busy={busy}
        hasContent={Boolean(draft.trim() || attachments.length)}
        onFiles={files => void addFiles(files)}
        onPick={() => inputRef.current?.click()}
        onSubmit={submit}
      />
    </form>
  );
}
