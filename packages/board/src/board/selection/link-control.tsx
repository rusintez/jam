import * as React from "react";
import { LinkIcon } from "../icons/icons";
import { useLinkEditor } from "./use-link-editor";

type ILinkControlProps = {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
};

type ILinkPopoverProps = {
  value: string;
  error: string;
  onValueChange: (value: string) => void;
  onApply: () => void;
  onCancel: () => void;
};

const LinkPopover = ({
  value,
  error,
  onValueChange,
  onApply,
  onCancel,
}: ILinkPopoverProps) => (
  <form
    className="board-link-popover"
    aria-label="Link URL"
    onSubmit={event => {
      event.preventDefault();
      onApply();
    }}
    onPointerDown={event => event.stopPropagation()}
  >
    <input
      autoFocus
      value={value}
      aria-label="Link URL"
      placeholder="https://example.com"
      onChange={event => onValueChange(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
      }}
    />
    <button type="submit">Apply</button>
    <button type="button" aria-label="Cancel link" onClick={onCancel}>
      ×
    </button>
    {error ? (
      <span className="board-link-error" role="alert">
        {error}
      </span>
    ) : null}
  </form>
);

export const LinkControl = ({ open, onOpen, onClose }: ILinkControlProps) => {
  const link = useLinkEditor(open, onOpen, onClose);
  return (
    <div className="board-link-group">
      <button
        type="button"
        className="board-format-btn"
        aria-label="Add or remove link"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Link"
        onPointerDown={event => {
          event.preventDefault();
          link.toggle();
        }}
      >
        {LinkIcon}
      </button>
      {open ? (
        <LinkPopover
          value={link.value}
          error={link.error}
          onValueChange={value => {
            link.setValue(value);
            link.setError("");
          }}
          onApply={link.apply}
          onCancel={link.cancel}
        />
      ) : null}
    </div>
  );
};
