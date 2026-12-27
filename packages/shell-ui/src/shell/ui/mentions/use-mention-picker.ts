import * as React from "react";
import {
  filterMentionGroups,
  flattenMentionGroups,
  type IMentionGroup,
  type IMentionTarget,
} from "../../engine/mentions";
import {
  insertMentionChipAtToken,
  tokenAtCaret,
  type IComposerToken,
} from "./composer-dom";
import { useMentionDirectory } from "./mention-directory";

export type IMentionPickerState = {
  open: boolean;
  query: string;
  activeIndex: number;
  groups: IMentionGroup[];
  targets: IMentionTarget[];
  setActiveIndex: (index: number) => void;
  close: () => void;
  sync: () => void;
  pick: (index: number) => boolean;
  dismiss: () => void;
  allowAtKey: () => void;
  moveActive: (delta: number) => void;
};

type IPickerStore = {
  open: boolean;
  query: string;
  activeIndex: number;
  tokenRef: React.MutableRefObject<IComposerToken | null>;
  suppressedRef: React.MutableRefObject<IComposerToken | null>;
  setActiveIndex: (index: number) => void;
  close: () => void;
  allowAtKey: () => void;
  apply: (token: IComposerToken) => void;
};

const usePickerStore = (): IPickerStore => {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const tokenRef = React.useRef<IComposerToken | null>(null);
  const queryRef = React.useRef("");
  const suppressedRef = React.useRef<IComposerToken | null>(null);
  const close = React.useCallback(() => {
    tokenRef.current = null;
    queryRef.current = "";
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);
  const allowAtKey = React.useCallback(() => {
    suppressedRef.current = null;
  }, []);
  const apply = (token: IComposerToken) => {
    tokenRef.current = token;
    if (token.query !== queryRef.current) {
      queryRef.current = token.query;
      setActiveIndex(0);
    }
    setQuery(token.query);
    setOpen(true);
  };
  return {
    open,
    query,
    activeIndex,
    tokenRef,
    suppressedRef,
    setActiveIndex,
    close,
    allowAtKey,
    apply,
  };
};

const isSuppressedBy = (
  sup: IComposerToken | null,
  token: IComposerToken,
): boolean =>
  Boolean(
    sup &&
    sup.node === token.node &&
    sup.atIndex === token.atIndex &&
    token.query.startsWith(sup.query),
  );

const syncPickerFromCaret = (
  store: IPickerStore,
  inputRef: React.RefObject<HTMLDivElement | null>,
) => {
  const root = inputRef.current;
  if (!root) return;
  const token = tokenAtCaret(root);
  if (!token) {
    store.suppressedRef.current = null;
    store.close();
    return;
  }
  if (isSuppressedBy(store.suppressedRef.current, token)) {
    store.close();
    return;
  }
  store.suppressedRef.current = null;
  store.apply(token);
};

const pickTargetAt = (
  store: IPickerStore,
  inputRef: React.RefObject<HTMLDivElement | null>,
  target: IMentionTarget | undefined,
): boolean => {
  const root = inputRef.current;
  const token = store.tokenRef.current ?? (root ? tokenAtCaret(root) : null);
  if (!root || !target || !token) return false;
  insertMentionChipAtToken(token, target);
  store.suppressedRef.current = null;
  store.close();
  return true;
};

const dismissPicker = (
  store: IPickerStore,
  inputRef: React.RefObject<HTMLDivElement | null>,
) => {
  const root = inputRef.current;
  const token = root ? tokenAtCaret(root) : null;
  if (token) store.suppressedRef.current = token;
  store.close();
};

/** Caret-driven picker state for the contenteditable composer field. */
export const useMentionPicker = (
  inputRef: React.RefObject<HTMLDivElement | null>,
): IMentionPickerState => {
  const { directory } = useMentionDirectory();
  const store = usePickerStore();
  const sync = React.useCallback(
    () => syncPickerFromCaret(store, inputRef),
    [store, inputRef],
  );
  React.useEffect(() => {
    const onSelectionChange = () => {
      const root = inputRef.current;
      if (root && document.activeElement === root) sync();
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, [inputRef, sync]);
  const groups = React.useMemo(
    () =>
      store.open ? filterMentionGroups({ query: store.query, directory }) : [],
    [store.open, store.query, directory],
  );
  const targets = React.useMemo(() => flattenMentionGroups(groups), [groups]);
  return {
    open: store.open,
    query: store.query,
    activeIndex: store.activeIndex,
    groups,
    targets,
    setActiveIndex: store.setActiveIndex,
    close: store.close,
    sync,
    pick: index => pickTargetAt(store, inputRef, targets[index]),
    dismiss: () => dismissPicker(store, inputRef),
    allowAtKey: store.allowAtKey,
    moveActive: delta => {
      if (targets.length === 0) return;
      const next =
        (store.activeIndex + delta + targets.length) % targets.length;
      store.setActiveIndex(next);
    },
  };
};
