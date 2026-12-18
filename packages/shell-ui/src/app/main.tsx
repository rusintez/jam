import * as React from "react";
import { createRoot } from "react-dom/client";
import { ShellApp } from "../shell/ui/ShellApp";
import { createHttpTransport } from "../shell/transport/http";
import { requestReload, startVersionWatch } from "./auto-update";
import { SHELL_BUILD_ID } from "./build-info";

const transport = createHttpTransport();

const registerServiceWorker = () => {
  if (!("serviceWorker" in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) requestReload();
  });
  void navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then(registration => {
      const update = () => {
        void registration.update().catch(() => undefined);
      };
      globalThis.setInterval(update, 60_000);
      window.addEventListener("focus", update);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") update();
      });
    })
    .catch(error => console.error("Service worker registration failed", error));
};

startVersionWatch(SHELL_BUILD_ID);
if (import.meta.env.PROD) {
  window.addEventListener("load", registerServiceWorker);
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ShellApp transport={transport} />
  </React.StrictMode>,
);
