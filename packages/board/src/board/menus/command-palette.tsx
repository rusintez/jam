import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { buildCommands } from "./commands/build";
import { commandIcon } from "./command-icon";
import { CommandDialog } from "./command-dialog";
import type { Command } from "./types";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

function usePaletteResults(
  state: BoardState,
  api: BoardApi,
  onSearchImages: () => void,
  onSearchIcons: () => void,
  query: string,
  images?: boolean,
) {
  const commands = buildCommands(state, api, onSearchImages, onSearchIcons, {
    images,
  });
  const withIcons = commands.map(command => ({
    ...command,
    icon: command.icon ?? commandIcon(command, state),
  }));
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? withIcons.filter(command =>
        `${command.label} ${command.group} ${command.keywords ?? ""} ${
          command.hint ?? ""
        }`
          .toLowerCase()
          .includes(needle),
      )
    : withIcons;
  return filtered;
}

function usePaletteFocus(
  open: boolean,
  setQuery: React.Dispatch<React.SetStateAction<string>>,
  setActive: React.Dispatch<React.SetStateAction<number>>,
  inputRef: React.RefObject<HTMLInputElement | null>,
) {
  React.useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, setQuery, setActive, inputRef]);
}

function usePaletteScroll(
  open: boolean,
  activeIndex: number,
  listRef: React.RefObject<HTMLDivElement | null>,
) {
  React.useEffect(() => {
    if (!open) return;
    const activeElement = listRef.current?.querySelector<HTMLElement>(
      `[data-command-index="${activeIndex}"]`,
    );
    activeElement?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, listRef]);
}

const usePaletteState = () => {
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  return { query, setQuery, active, setActive, inputRef };
};

export function CommandPalette({
  open,
  onClose,
  state,
  api,
  images,
  onSearchImages,
  onSearchIcons,
}: {
  open: boolean;
  onClose: () => void;
  state: BoardState;
  api: BoardApi;
  onSearchImages: () => void;
  onSearchIcons: () => void;
  images?: boolean;
}) {
  const { query, setQuery, active, setActive, inputRef } = usePaletteState();
  const listRef = React.useRef<HTMLDivElement>(null);
  const filtered = usePaletteResults(
    state,
    api,
    onSearchImages,
    onSearchIcons,
    query,
    images,
  );
  const activeIndex = Math.min(active, Math.max(0, filtered.length - 1));
  usePaletteFocus(open, setQuery, setActive, inputRef);
  usePaletteScroll(open, activeIndex, listRef);
  if (!open) return null;
  const execute = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    window.setTimeout(() => command.run(), 0);
  };
  return (
    <CommandDialog
      query={query}
      setQuery={setQuery}
      activeIndex={activeIndex}
      setActive={setActive}
      filtered={filtered}
      inputRef={inputRef}
      listRef={listRef}
      onClose={onClose}
      onExecute={execute}
    />
  );
}
