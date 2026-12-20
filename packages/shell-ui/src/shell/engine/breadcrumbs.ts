import type { IShellNav } from "../model/types";

export type IShellBreadcrumb = {
  id: string;
  label: string;
  current: boolean;
};

const SECTION_LABELS: Record<
  Exclude<IShellNav, "thread" | "thread-settings" | "cos">,
  string
> = {
  inbox: "Inbox",
  library: "Library",
  drive: "Drive",
  settings: "Settings",
};

const threadCrumbs = (
  projectName: string | null | undefined,
  threadTitle: string | null | undefined,
): IShellBreadcrumb[] => {
  const project = projectName?.trim();
  return [
    ...(project ? [{ id: "project", label: project, current: false }] : []),
    {
      id: "thread",
      label: threadTitle?.trim() || "Thread",
      current: true,
    },
  ];
};

export const shellBreadcrumbs = (input: {
  workspaceName: string | null | undefined;
  nav: IShellNav;
  projectName?: string | null;
  threadTitle?: string | null;
}): IShellBreadcrumb[] => {
  const workspace = {
    id: "workspace",
    label: input.workspaceName?.trim() || "Shell",
    current: false,
  };
  if (input.nav === "cos") {
    return [workspace, { id: "cos", label: "CoS", current: true }];
  }
  if (input.nav === "thread") {
    return [workspace, ...threadCrumbs(input.projectName, input.threadTitle)];
  }
  if (input.nav === "thread-settings") {
    return [
      workspace,
      ...threadCrumbs(input.projectName, input.threadTitle).map(crumb =>
        crumb.id === "thread" ? { ...crumb, current: false } : crumb,
      ),
      { id: "thread-settings", label: "Settings", current: true },
    ];
  }
  return [
    workspace,
    {
      id: input.nav,
      label: SECTION_LABELS[input.nav],
      current: true,
    },
  ];
};
