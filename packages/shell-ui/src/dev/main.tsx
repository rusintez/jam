import * as React from "react";
import { createRoot } from "react-dom/client";
import "@ui-sdk/core/layer.css";
import { ShellApp } from "../shell/ui/ShellApp";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ShellApp demo />
  </React.StrictMode>,
);
