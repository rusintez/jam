import * as React from "react";
import { serializeComposerSegments } from "../../engine/composer-mentions";
import {
  collapseComposerIfEmpty,
  composerSegmentsFromDom,
  insertTextAtSelection,
  placeComposerCaretAtEnd,
  removeChipNearCaret,
  renderComposerValue,
} from "./composer-dom";
import { MentionPicker } from "./MentionPicker";
import {
  useMentionPicker,
  type IMentionPickerState,
} from "./use-mention-picker";

export {
  composerSelectionOffsets,
  partFromChipElement,
  tokenAtCaret,
  type IComposerToken,
} from "./composer-dom";

export type IMentionComposerInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  ariaLabel: string;
  accountId: string | null;
  inputRef: React.RefObject<HTMLDivElement | null>;
};

const useComposerValueSync = (
  inputRef: React.RefObject<HTMLDivElement | null>,
  value: string,
) => {
  React.useEffect(() => {
    const root = inputRef.current;
    if (!root) return;
    const current = serializeComposerSegments(composerSegmentsFromDom(root));
    if (current === value) return;
    renderComposerValue(root, value);
    if (document.activeElement === root) placeComposerCaretAtEnd(root);
  }, [value, inputRef]);
};

const isPlainAtKey = (event: React.KeyboardEvent<HTMLDivElement>) =>
  event.key === "@" && !event.metaKey && !event.ctrlKey && !event.altKey;

const removeChipKey = (
  event: React.KeyboardEvent<HTMLDivElement>,
  root: HTMLElement,
  emitChange: () => void,
  picker: IMentionPickerState,
): boolean => {
  const isDelete = event.key === "Backspace" || event.key === "Delete";
  if (!isDelete || event.metaKey || event.ctrlKey) return false;
  if (!removeChipNearCaret(root, event.key)) return false;
  event.preventDefault();
  collapseComposerIfEmpty(root);
  emitChange();
  picker.sync();
  return true;
};

const tryPick = (
  picker: IMentionPickerState,
  emitChange: () => void,
): boolean => {
  if (picker.targets.length === 0) return false;
  if (picker.pick(picker.activeIndex)) emitChange();
  return true;
};

const handleNavKeys = (
  event: React.KeyboardEvent<HTMLDivElement>,
  picker: IMentionPickerState,
): boolean => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    picker.moveActive(event.key === "ArrowDown" ? 1 : -1);
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    picker.dismiss();
    return true;
  }
  return false;
};

const handleCommitKeys = (
  event: React.KeyboardEvent<HTMLDivElement>,
  picker: IMentionPickerState,
  emitChange: () => void,
  onSubmit: () => void,
): void => {
  if (event.shiftKey) return;
  if (event.key === "Enter") {
    event.preventDefault();
    if (!tryPick(picker, emitChange)) onSubmit();
    return;
  }
  if (event.key === "Tab" && picker.targets.length > 0) {
    event.preventDefault();
    tryPick(picker, emitChange);
  }
};

const handleIdleKey = (
  event: React.KeyboardEvent<HTMLDivElement>,
  root: HTMLElement,
  emitChange: () => void,
  onSubmit: () => void,
): void => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (event.shiftKey) {
    if (insertTextAtSelection(root, "\n")) emitChange();
    return;
  }
  onSubmit();
};

type IKeyHandlerArgs = {
  inputRef: React.RefObject<HTMLDivElement | null>;
  picker: IMentionPickerState;
  emitChange: () => void;
  onSubmit: () => void;
  composingRef: React.MutableRefObject<boolean>;
};

const pastePlainText = (
  event: React.ClipboardEvent<HTMLDivElement>,
  root: HTMLElement | null,
  emitChange: () => void,
  picker: IMentionPickerState,
) => {
  if (!root) return;
  event.preventDefault();
  const text = event.clipboardData.getData("text/plain");
  if (!text || !insertTextAtSelection(root, text)) return;
  emitChange();
  picker.sync();
};

const useComposerHandlers = (args: IKeyHandlerArgs) => {
  const { inputRef, picker, emitChange, onSubmit, composingRef } = args;
  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (composingRef.current || event.nativeEvent.isComposing) return;
      const root = inputRef.current;
      if (!root) return;
      if (isPlainAtKey(event)) picker.allowAtKey();
      if (removeChipKey(event, root, emitChange, picker)) return;
      if (picker.open) {
        if (!handleNavKeys(event, picker)) {
          handleCommitKeys(event, picker, emitChange, onSubmit);
        }
        return;
      }
      handleIdleKey(event, root, emitChange, onSubmit);
    },
    [composingRef, emitChange, inputRef, onSubmit, picker],
  );
  const onInput = React.useCallback(() => {
    const root = inputRef.current;
    if (!root) return;
    collapseComposerIfEmpty(root);
    emitChange();
    picker.sync();
  }, [emitChange, inputRef, picker]);
  const onPaste = React.useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) =>
      pastePlainText(event, inputRef.current, emitChange, picker),
    [emitChange, inputRef, picker],
  );
  const onCompositionStart = React.useCallback(() => {
    composingRef.current = true;
  }, [composingRef]);
  const onCompositionEnd = React.useCallback(() => {
    composingRef.current = false;
  }, [composingRef]);
  return { onKeyDown, onInput, onPaste, onCompositionStart, onCompositionEnd };
};

type IComposerSurfaceProps = {
  inputRef: React.RefObject<HTMLDivElement | null>;
  placeholder: string;
  ariaLabel: string;
  open: boolean;
  listId: string;
  activeDescendant: string | undefined;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  onBlur: () => void;
  onInput: () => void;
  onPaste: (event: React.ClipboardEvent<HTMLDivElement>) => void;
  onCompositionStart: () => void;
  onCompositionEnd: () => void;
};

const ComposerSurface = ({
  inputRef,
  placeholder,
  ariaLabel,
  open,
  listId,
  activeDescendant,
  ...handlers
}: IComposerSurfaceProps) => (
  <div
    ref={inputRef}
    className="shell-composer-input"
    contentEditable
    suppressContentEditableWarning
    role="combobox"
    aria-expanded={open}
    aria-autocomplete="list"
    aria-controls={listId}
    aria-activedescendant={activeDescendant}
    aria-label={ariaLabel}
    data-placeholder={placeholder}
    spellCheck
    {...handlers}
  />
);

function PickerSlot({
  picker,
  listId,
  accountId,
  onPick,
}: {
  picker: IMentionPickerState;
  listId: string;
  accountId: string | null;
  onPick: (index: number) => void;
}) {
  if (!picker.open) return null;
  return (
    <MentionPicker
      groups={picker.groups}
      query={picker.query}
      activeIndex={picker.activeIndex}
      accountId={accountId}
      listId={listId}
      onPick={onPick}
      onHover={picker.setActiveIndex}
    />
  );
}

const useComposerEmit = (
  inputRef: React.RefObject<HTMLDivElement | null>,
  onChange: (value: string) => void,
) =>
  React.useCallback(() => {
    const root = inputRef.current;
    if (root) {
      onChange(serializeComposerSegments(composerSegmentsFromDom(root)));
    }
  }, [inputRef, onChange]);

const activeOptionId = (listId: string, picker: IMentionPickerState) =>
  picker.open && picker.targets.length > 0
    ? `${listId}-option-${picker.activeIndex}`
    : undefined;

export function MentionComposerInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  ariaLabel,
  accountId,
  inputRef,
}: IMentionComposerInputProps) {
  const listId = React.useId();
  const picker = useMentionPicker(inputRef);
  const composingRef = React.useRef(false);
  useComposerValueSync(inputRef, value);
  const emitChange = useComposerEmit(inputRef, onChange);
  const handlers = useComposerHandlers({
    inputRef,
    picker,
    emitChange,
    onSubmit,
    composingRef,
  });
  const handlePick = (index: number) => {
    if (picker.pick(index)) emitChange();
    inputRef.current?.focus();
  };
  return (
    <div className="shell-composer-field">
      <PickerSlot
        picker={picker}
        listId={listId}
        accountId={accountId}
        onPick={handlePick}
      />
      <ComposerSurface
        inputRef={inputRef}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        open={picker.open}
        listId={listId}
        activeDescendant={activeOptionId(listId, picker)}
        onBlur={picker.close}
        {...handlers}
      />
    </div>
  );
}
