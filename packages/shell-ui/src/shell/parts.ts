import { createParts } from "@ui-sdk/react/primitive";
import { shell } from "./shell";

const { Root, Sidebar, Main, Context } = createParts(shell, {
  root: "div",
  sidebar: "aside",
  main: "main",
  context: "aside",
});

export {
  Root as ShellRoot,
  Sidebar as ShellSidebar,
  Main as ShellMain,
  Context as ShellContext,
};
