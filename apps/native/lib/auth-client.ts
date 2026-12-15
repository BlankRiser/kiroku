import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import Constants from "expo-constants";
import {
  getItem,
  getItemAsync,
  setItem,
  setItemAsync,
} from "expo-secure-store";

import type { ServerInstance } from "./server-store";

function createExpoAuthClient(baseURL: string, storagePrefix: string) {
  const scheme = (Constants.expoConfig?.scheme as string) || "kiroku";

  return createAuthClient({
    baseURL,
    plugins: [
      expoClient({
        scheme,
        storagePrefix,
        storage: {
          getItem,
          setItem,
          getItemAsync,
          setItemAsync,
        },
      }),
    ],
  });
}

export type ServerAuthClient = ReturnType<typeof createExpoAuthClient>;

const authClientCache = new Map<string, ServerAuthClient>();
let activeAuthClient: ServerAuthClient | null = null;

export function getServerAuthClient(server: ServerInstance): ServerAuthClient {
  const cacheKey = `${server.id}:${server.url}`;
  const cached = authClientCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const scheme = (Constants.expoConfig?.scheme as string) || "kiroku";
  const client = createExpoAuthClient(server.url, `${scheme}_${server.id}`);
  authClientCache.set(cacheKey, client);
  return client;
}

export function setActiveAuthClient(client: ServerAuthClient | null): void {
  activeAuthClient = client;
}

export function getActiveAuthClient(): ServerAuthClient | null {
  return activeAuthClient;
}
