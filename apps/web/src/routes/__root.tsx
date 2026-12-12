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
  useRouterState,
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
          "Kiroku is a minimal, keyboard-first personal workspace to capture, organize, and protect the things worth remembering.",
      },
      {
        name: "theme-color",
        content: "#36493D",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        property: "og:site_name",
        content: "Kiroku",
      },
      {
        property: "og:title",
        content: "Kiroku — Personal Memo Stream",
      },
      {
        property: "og:description",
        content:
          "Minimal, keyboard-first personal workspace for capturing thoughts, links, rich previews, and private PIN-protected memos.",
      },
      {
        property: "og:image",
        content: "/og-image.png",
      },
      {
        name: "twitter:card",
        content: "summary_large_image",
      },
      {
        name: "twitter:title",
        content: "Kiroku — Personal Memo Stream",
      },
      {
        name: "twitter:description",
        content:
          "Minimal, keyboard-first personal workspace for capturing thoughts, links, rich previews, and private PIN-protected memos.",
      },
      {
        name: "twitter:image",
        content: "/og-image.png",
      },
    ],
    links: [
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/favicon.svg",
      },
      {
        rel: "icon",
        type: "image/png",
        sizes: "192x192",
        href: "/favicon-192.png",
      },
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/apple-touch-icon.png",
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
  const isLoginRoute = useRouterState({
    select: (state) => state.location.pathname === "/login",
  });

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
                  {isLoginRoute ? (
                    <Outlet />
                  ) : (
                    <AppShell>
                      <Outlet />
                    </AppShell>
                  )}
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
