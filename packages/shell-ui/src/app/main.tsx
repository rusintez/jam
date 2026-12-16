import * as React from "react";
import { createRoot } from "react-dom/client";
import { ShellApp } from "../shell/ui/ShellApp";
import { createHttpTransport } from "../shell/transport/http";

const transport = createHttpTransport();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ShellApp transport={transport} demo />
  </React.StrictMode>,
);
