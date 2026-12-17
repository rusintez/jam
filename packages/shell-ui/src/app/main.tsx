import * as React from "react";
import { createRoot } from "react-dom/client";
import { ShellApp } from "../shell/ui/ShellApp";
import { createHttpTransport } from "../shell/transport/http";

const transport = createHttpTransport();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch(error =>
        console.error("Service worker registration failed", error),
      );
  });
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ShellApp transport={transport} />
  </React.StrictMode>,
);
