import * as React from "react";

export function StudioHeader({ children }: { children?: React.ReactNode }) {
  return <header className="shell-studio-head">{children}</header>;
}
