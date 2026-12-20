import * as React from "react";
import { usePart } from "@ui-sdk/react/primitive";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PerfStats } from "./PerfStats";
import { PublicBoardRoute } from "./PublicBoardRoute";
import { ThemeProvider } from "./theme";
import { useShellController } from "./use-shell-controller";
import {
  CosRoute,
  DriveRoute,
  InboxRoute,
  InviteRoute,
  LibraryRoute,
  RootGate,
  ShellControllerContext,
  ShellGate,
  ShellStateProvider,
  ThreadRoute,
  ThreadSettingsRoute,
  AccountFallback,
  AccountSettingsRoute,
  LegacyAccountRedirect,
} from "./ShellRoutes";
import type { IShellTransport } from "../transport/types";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles/shell.css";

export type IShellAppProps = {
  transport?: IShellTransport;
};

function ShellAppRoutes({ transport }: { transport?: IShellTransport }) {
  const controller = useShellController(transport);
  return usePart(
    controller.handle,
    "root",
    {},
    {
      className: "shell-root",
      children: current => (
        <ShellControllerContext.Provider value={controller}>
          <ShellStateProvider value={current}>
            <ThemeProvider>
              <PerfStats />
              <TooltipProvider delay={200}>
                <Routes>
                  <Route
                    path="/share/boards/:token"
                    element={<PublicBoardRoute />}
                  />
                  <Route path="/invite/:token" element={<InviteRoute />} />
                  <Route path="/w/*" element={<LegacyAccountRedirect />} />
                  <Route path="/a/:accountId" element={<ShellGate />}>
                    <Route index element={<Navigate to="inbox" replace />} />
                    <Route path="inbox" element={<InboxRoute />} />
                    <Route path="cos" element={<CosRoute />} />
                    <Route path="library" element={<LibraryRoute />} />
                    <Route path="drive" element={<DriveRoute />} />
                    <Route path="settings" element={<AccountSettingsRoute />} />
                    <Route path="threads/:threadId" element={<ThreadRoute />} />
                    <Route
                      path="threads/:threadId/settings"
                      element={<ThreadSettingsRoute />}
                    />
                    <Route path="*" element={<AccountFallback />} />
                  </Route>
                  <Route path="*" element={<RootGate />} />
                </Routes>
              </TooltipProvider>
            </ThemeProvider>
          </ShellStateProvider>
        </ShellControllerContext.Provider>
      ),
    },
    "div",
  );
}

export function ShellApp({ transport: provided }: IShellAppProps = {}) {
  return (
    <BrowserRouter>
      <ShellAppRoutes transport={provided} />
    </BrowserRouter>
  );
}
