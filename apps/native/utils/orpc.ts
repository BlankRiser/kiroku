import type { AppRouterClient } from "@kiroku/api/routers/index";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { Platform } from "react-native";

import { getActiveAuthClient } from "@/lib/auth-client";

let activePrivateToken: string | null = null;

export function setActivePrivateToken(token: string | null): void {
  activePrivateToken = token;
}

export function getActivePrivateToken(): string | null {
  return activePrivateToken;
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      console.log(error);
    },
  }),
});

async function expoFetch(request: Request, init?: RequestInit) {
  const { fetch } = await import("expo/fetch");

  return fetch(request.url, {
    body: await request.blob(),
    headers: request.headers,
    method: request.method,
    signal: request.signal,
    ...init,
  });
}

export function createServerOrpc(serverUrl: string) {
  const link = new RPCLink({
    url: `${serverUrl}/rpc`,
    fetch(request, init) {
      return expoFetch(request, {
        ...init,
        // Better Auth Expo forwards the session cookie manually on native.
        credentials: Platform.OS === "web" ? "include" : "omit",
      });
    },
    async headers() {
      if (Platform.OS === "web") {
        if (activePrivateToken) {
          return { "x-kiroku-private-token": activePrivateToken };
        }
        return {};
      }
      const headers = new Map<string, string>();
      const activeClient = getActiveAuthClient();
      const cookies = activeClient ? await activeClient.getCookie() : null;
      if (cookies) {
        headers.set("Cookie", cookies);
      }
      if (activePrivateToken) {
        headers.set("x-kiroku-private-token", activePrivateToken);
      }
      return Object.fromEntries(headers);
    },
  });

  const client: AppRouterClient = createORPCClient(link);
  const orpc = createTanstackQueryUtils(client);

  return { client, orpc };
}

export type ServerOrpc = ReturnType<typeof createServerOrpc>["orpc"];
