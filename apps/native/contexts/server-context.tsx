import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  getServerAuthClient,
  type ServerAuthClient,
  setActiveAuthClient,
} from "@/lib/auth-client";
import {
  createServerId,
  loadSavedServers,
  persistActiveServerId,
  persistServers,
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

interface ServerContextType {
  activeServer: ServerInstance | null;
  authClient: ServerAuthClient | null;
  connectToServer: (input: {
    name?: string;
    url: string;
  }) => Promise<ConnectResult>;
  disconnectServer: () => Promise<void>;
  isHydrated: boolean;
  orpc: ServerOrpc | null;
  removeServer: (id: string) => Promise<void>;
  selectServer: (
    id: string,
    options?: { validate?: boolean }
  ) => Promise<ConnectResult>;
  servers: ServerInstance[];
}

const ServerContext = createContext<ServerContextType | undefined>(undefined);

export function ServerProvider({ children }: { children: React.ReactNode }) {
  const [servers, setServers] = useState<ServerInstance[]>([]);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;

    loadSavedServers()
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setServers(loaded.servers);
        setActiveServerId(loaded.activeServerId);
      })
      .finally(() => {
        if (!cancelled) {
          setIsHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeServer = useMemo(
    () => servers.find((server) => server.id === activeServerId) ?? null,
    [servers, activeServerId]
  );

  const authClient = useMemo(() => {
    if (!activeServer) {
      setActiveAuthClient(null);
      return null;
    }
    const client = getServerAuthClient(activeServer);
    setActiveAuthClient(client);
    return client;
  }, [activeServer]);

  const orpc = useMemo(() => {
    if (!activeServer) {
      return null;
    }
    return createServerOrpc(activeServer.url).orpc;
  }, [activeServer]);

  const connectToServer = useCallback(
    async (input: { name?: string; url: string }): Promise<ConnectResult> => {
      const validation = await validateServerConnection(input.url);
      if (!validation.ok) {
        return { ok: false, error: validation.error };
      }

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

      setServers(nextServers);
      setActiveServerId(targetServer.id);
      queryClient.clear();

      await Promise.all([
        persistServers(nextServers),
        persistActiveServerId(targetServer.id),
      ]);

      return { ok: true, server: targetServer };
    },
    [servers]
  );

  const selectServer = useCallback(
    async (
      id: string,
      options?: { validate?: boolean }
    ): Promise<ConnectResult> => {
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

      setServers(nextServers);
      setActiveServerId(id);
      queryClient.clear();

      await Promise.all([
        persistServers(nextServers),
        persistActiveServerId(id),
      ]);

      return { ok: true, server: updated };
    },
    [servers]
  );

  const removeServer = useCallback(
    async (id: string) => {
      const nextServers = servers.filter((s) => s.id !== id);
      const removingActive = activeServerId === id;

      setServers(nextServers);
      if (removingActive) {
        setActiveServerId(null);
        queryClient.clear();
      }

      await Promise.all([
        persistServers(nextServers),
        removingActive ? persistActiveServerId(null) : Promise.resolve(),
      ]);
    },
    [servers, activeServerId]
  );

  const disconnectServer = useCallback(async () => {
    setActiveServerId(null);
    queryClient.clear();
    await persistActiveServerId(null);
  }, []);

  const value = useMemo<ServerContextType>(
    () => ({
      servers,
      activeServer,
      isHydrated,
      authClient,
      orpc,
      connectToServer,
      selectServer,
      removeServer,
      disconnectServer,
    }),
    [
      servers,
      activeServer,
      isHydrated,
      authClient,
      orpc,
      connectToServer,
      selectServer,
      removeServer,
      disconnectServer,
    ]
  );

  return (
    <ServerContext.Provider value={value}>{children}</ServerContext.Provider>
  );
}

export function useServer(): ServerContextType {
  const context = useContext(ServerContext);
  if (!context) {
    throw new Error("useServer must be used within ServerProvider");
  }
  return context;
}

export function useActiveAuthClient(): ServerAuthClient {
  const { authClient } = useServer();
  if (!authClient) {
    throw new Error("useActiveAuthClient requires an active server");
  }
  return authClient;
}

export function useActiveOrpc(): ServerOrpc {
  const { orpc } = useServer();
  if (!orpc) {
    throw new Error("useActiveOrpc requires an active server");
  }
  return orpc;
}
