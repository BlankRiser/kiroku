import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";

import {
  getServerAuthClient,
  type ServerAuthClient,
  setActiveAuthClient,
} from "@/lib/auth-client";
import { createMmkvJsonStorage } from "@/lib/mmkv-storage";
import {
  createServerId,
  loadSavedServers,
  type ServerInstance,
} from "@/lib/server-store";
import {
  deriveServerName,
  validateServerConnection,
} from "@/lib/server-validation";
import { createServerOrpc, queryClient, type ServerOrpc } from "@/utils/orpc";

type ConnectResult =
  | { ok: true; server: ServerInstance }
  | { ok: false; error: string };

interface PersistedServerState {
  activeServerId: string | null;
  servers: ServerInstance[];
}

interface ServerStoreState extends PersistedServerState {
  activeServer: ServerInstance | null;
  authClient: ServerAuthClient | null;
  connectToServer: (input: {
    name?: string;
    url: string;
  }) => Promise<ConnectResult>;
  disconnectServer: () => Promise<void>;
  finishHydration: () => void;
  isHydrated: boolean;
  orpc: ServerOrpc | null;
  removeServer: (id: string) => Promise<void>;
  selectServer: (
    id: string,
    options?: { validate?: boolean }
  ) => Promise<ConnectResult>;
}

const orpcCache = new Map<string, ServerOrpc>();

function getCachedOrpc(url: string): ServerOrpc {
  const existing = orpcCache.get(url);
  if (existing) {
    return existing;
  }
  const created = createServerOrpc(url).orpc;
  orpcCache.set(url, created);
  return created;
}

function deriveServerHandles(
  servers: readonly ServerInstance[],
  activeServerId: string | null
): {
  activeServer: ServerInstance | null;
  authClient: ServerAuthClient | null;
  orpc: ServerOrpc | null;
} {
  const activeServer =
    servers.find((server) => server.id === activeServerId) ?? null;

  if (!activeServer) {
    setActiveAuthClient(null);
    return { activeServer: null, authClient: null, orpc: null };
  }

  const authClient = getServerAuthClient(activeServer);
  setActiveAuthClient(authClient);
  const orpc = getCachedOrpc(activeServer.url);
  return { activeServer, authClient, orpc };
}

export const useServerStore = create<ServerStoreState>()(
  persist(
    (set, get) => ({
      servers: [],
      activeServerId: null,
      activeServer: null,
      authClient: null,
      orpc: null,
      isHydrated: false,

      finishHydration: () => {
        const { servers, activeServerId } = get();
        if (servers.length > 0) {
          set({
            ...deriveServerHandles(servers, activeServerId),
            isHydrated: true,
          });
          return;
        }

        // One-time migration from legacy SecureStore if MMKV is empty
        loadSavedServers()
          .then((legacy) => {
            if (legacy.servers.length > 0) {
              set({
                servers: legacy.servers,
                activeServerId: legacy.activeServerId,
                ...deriveServerHandles(legacy.servers, legacy.activeServerId),
                isHydrated: true,
              });
              return;
            }
            set({ isHydrated: true });
          })
          .catch(() => {
            set({ isHydrated: true });
          });
      },

      connectToServer: async (input) => {
        const validation = await validateServerConnection(input.url);
        if (!validation.ok) {
          return { ok: false, error: validation.error };
        }

        const { servers } = get();
        const now = Date.now();
        const existing = servers.find((s) => s.url === validation.url);
        const targetServer: ServerInstance = existing
          ? {
              ...existing,
              name: input.name?.trim() ? input.name.trim() : existing.name,
              lastConnectedAt: now,
            }
          : {
              id: createServerId(),
              name: deriveServerName(input.name, validation.url),
              url: validation.url,
              createdAt: now,
              lastConnectedAt: now,
            };

        const nextServers = existing
          ? servers.map((s) => (s.id === existing.id ? targetServer : s))
          : [targetServer, ...servers];

        queryClient.clear();
        set({
          servers: nextServers,
          activeServerId: targetServer.id,
          ...deriveServerHandles(nextServers, targetServer.id),
        });

        return { ok: true, server: targetServer };
      },

      selectServer: async (id, options) => {
        const { servers } = get();
        const target = servers.find((s) => s.id === id);
        if (!target) {
          return { ok: false, error: "Server not found" };
        }

        if (options?.validate !== false) {
          const validation = await validateServerConnection(target.url);
          if (!validation.ok) {
            return { ok: false, error: validation.error };
          }
        }

        const updated: ServerInstance = {
          ...target,
          lastConnectedAt: Date.now(),
        };
        const nextServers = servers.map((s) => (s.id === id ? updated : s));

        queryClient.clear();
        set({
          servers: nextServers,
          activeServerId: id,
          ...deriveServerHandles(nextServers, id),
        });

        return { ok: true, server: updated };
      },

      removeServer: (id) => {
        const { servers, activeServerId } = get();
        const nextServers = servers.filter((s) => s.id !== id);
        const removingActive = activeServerId === id;
        const nextActiveId = removingActive ? null : activeServerId;

        if (removingActive) {
          queryClient.clear();
        }

        set({
          servers: nextServers,
          activeServerId: nextActiveId,
          ...deriveServerHandles(nextServers, nextActiveId),
        });
        return Promise.resolve();
      },

      disconnectServer: () => {
        const { servers } = get();
        queryClient.clear();
        set({
          activeServerId: null,
          ...deriveServerHandles(servers, null),
        });
        return Promise.resolve();
      },
    }),
    {
      name: "kiroku.servers",
      storage: createMmkvJsonStorage<PersistedServerState>(),
      partialize: (state) => ({
        servers: state.servers,
        activeServerId: state.activeServerId,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) {
          queueMicrotask(() => {
            useServerStore.setState({ isHydrated: true });
          });
          return;
        }
        state.finishHydration();
      },
    }
  )
);

export function useServer() {
  return useServerStore(
    useShallow((state) => ({
      servers: state.servers,
      activeServer: state.activeServer,
      isHydrated: state.isHydrated,
      authClient: state.authClient,
      orpc: state.orpc,
      connectToServer: state.connectToServer,
      selectServer: state.selectServer,
      removeServer: state.removeServer,
      disconnectServer: state.disconnectServer,
    }))
  );
}

export function useActiveAuthClient(): ServerAuthClient {
  const authClient = useServerStore((state) => state.authClient);
  if (!authClient) {
    throw new Error("useActiveAuthClient requires an active server");
  }
  return authClient;
}

export function useActiveOrpc(): ServerOrpc {
  const orpc = useServerStore((state) => state.orpc);
  if (!orpc) {
    throw new Error("useActiveOrpc requires an active server");
  }
  return orpc;
}
