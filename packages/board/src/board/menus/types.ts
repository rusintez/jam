import type * as React from "react";

export type Command = {
  id: string;
  label: string;
  group: string;
  hint?: string;
  keywords?: string;
  icon?: React.ReactNode;
  run: () => void;
};
