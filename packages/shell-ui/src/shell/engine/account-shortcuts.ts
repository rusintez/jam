import {
  ariaKeyshortcuts,
  formatShortcut,
  matchesShortcut,
} from "@ui-sdk/core";

export const ACCOUNT_SWITCH_LIMIT = 9;

export const accountSwitchShortcut = (index: number): string | null =>
  index >= 0 && index < ACCOUNT_SWITCH_LIMIT ? `mod+${index + 1}` : null;

export const accountSwitchShortcutLabel = (
  index: number,
  apple?: boolean,
): string | null => {
  const shortcut = accountSwitchShortcut(index);
  return shortcut ? formatShortcut(shortcut, apple) : null;
};

export const accountSwitchAriaShortcut = (
  index: number,
  apple?: boolean,
): string | undefined => {
  const shortcut = accountSwitchShortcut(index);
  return shortcut ? ariaKeyshortcuts(shortcut, apple) : undefined;
};

export const accountSwitchIndexFromEvent = (
  event: KeyboardEvent,
  accountCount: number,
  apple?: boolean,
): number => {
  const limit = Math.min(accountCount, ACCOUNT_SWITCH_LIMIT);
  for (let index = 0; index < limit; index += 1) {
    const shortcut = accountSwitchShortcut(index);
    if (shortcut && matchesShortcut(event, shortcut, apple)) return index;
  }
  return -1;
};
