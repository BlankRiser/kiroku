import type { AppRouterClient } from "@kiroku/api/routers/index";
import { Toaster } from "@kiroku/ui/components/sonner";
import { TooltipProvider } from "@kiroku/ui/components/tooltip";
import { createORPCClient } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { MotionConfig } from "motion/react";
import { useState } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { PrivatePinDialogs } from "@/components/privacy/pin-dialogs";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { MemoWorkspaceProvider } from "@/hooks/use-memo-workspace";
import { PrivateMemosProvider } from "@/hooks/use-private-memos";
import { link, type orpc } from "@/utils/orpc";

import "../index.css";

export interface RouterAppContext {
  orpc: typeof orpc;
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  head: () => ({
    meta: [
      {
        title: "Kiroku — Personal Memo Stream",
      },
      {
        name: "description",
        content:
          "Minimal, keyboard-first personal productivity workspace for capturing thoughts, links, and Markdown memos.",
      },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.ico",
      },
    ],
  }),
});

function ThemedToaster() {
  const { resolvedMode } = useTheme();
  return <Toaster richColors theme={resolvedMode} />;
}

function RootComponent() {
  const [client] = useState<AppRouterClient>(() => createORPCClient(link));
  useState(() => createTanstackQueryUtils(client));

  return (
    <>
      <HeadContent />
      <MotionConfig reducedMotion="user">
        <HotkeysProvider
          defaultOptions={{
            hotkey: {
              ignoreInputs: true,
              preventDefault: true,
            },
          }}
        >
          <ThemeProvider>
            <TooltipProvider delay={250}>
              <PrivateMemosProvider>
                <MemoWorkspaceProvider>
                  <AppShell>
                    <Outlet />
                  </AppShell>
                  <PrivatePinDialogs />
                </MemoWorkspaceProvider>
              </PrivateMemosProvider>
            </TooltipProvider>
            <ThemedToaster />
          </ThemeProvider>
        </HotkeysProvider>
      </MotionConfig>
      <TanStackRouterDevtools position="bottom-right" />
      <ReactQueryDevtools buttonPosition="bottom-right" position="bottom" />
    </>
  );
}
