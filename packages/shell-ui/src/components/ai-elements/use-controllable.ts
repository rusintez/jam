import * as React from "react";

export const useControllableValue = <T>(
  prop: T | undefined,
  defaultValue: T,
  onChange?: (value: T) => void,
) => {
  const [internal, setInternal] = React.useState(defaultValue);
  const value = prop ?? internal;
  const setValue = React.useCallback(
    (next: T) => {
      if (prop === undefined) setInternal(next);
      onChange?.(next);
    },
    [onChange, prop],
  );
  return { value, setValue } as const;
};
