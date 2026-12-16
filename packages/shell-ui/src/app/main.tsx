import * as React from "react";
import { createRoot } from "react-dom/client";
import { InviteAccept } from "../shell/ui/InviteAccept";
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
const invite = /^\/invite\/([^/]+)\/?$/.exec(window.location.pathname);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {invite ? (
      <InviteAccept
        transport={transport}
        token={decodeURIComponent(invite[1] ?? "")}
      />
    ) : (
      <ShellApp transport={transport} />
    )}
  </React.StrictMode>,
);
