import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";
import { Platform } from "react-native";

export interface ServerInstance {
  createdAt: number;
  id: string;
  lastConnectedAt: number;
  name: string;
  url: string;
}

const SERVERS_LIST_KEY = "kiroku.servers.list";
const ACTIVE_SERVER_ID_KEY = "kiroku.servers.active_id";

async function getStorageItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return await getItemAsync(key);
}

async function setStorageItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    window.localStorage.setItem(key, value);
    return;
  }
  await setItemAsync(key, value);
}

async function deleteStorageItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    window.localStorage.removeItem(key);
    return;
  }
  await deleteItemAsync(key);
}

export function createServerId(): string {
  const timePart = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `srv_${timePart}_${randomPart}`;
}

export async function loadSavedServers(): Promise<{
  servers: ServerInstance[];
  activeServerId: string | null;
}> {
  const [rawList, activeId] = await Promise.all([
    getStorageItem(SERVERS_LIST_KEY),
    getStorageItem(ACTIVE_SERVER_ID_KEY),
  ]);

  if (!rawList) {
    return { servers: [], activeServerId: null };
  }

  try {
    const parsed = JSON.parse(rawList) as unknown;
    if (!Array.isArray(parsed)) {
      return { servers: [], activeServerId: null };
    }

    const servers = parsed.filter(
      (item): item is ServerInstance =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ServerInstance).id === "string" &&
        typeof (item as ServerInstance).name === "string" &&
        typeof (item as ServerInstance).url === "string" &&
        typeof (item as ServerInstance).createdAt === "number" &&
        typeof (item as ServerInstance).lastConnectedAt === "number"
    );

    const hasActive =
      activeId !== null && servers.some((server) => server.id === activeId);

    return {
      servers,
      activeServerId: hasActive ? activeId : null,
    };
  } catch {
    return { servers: [], activeServerId: null };
  }
}

export async function persistServers(servers: ServerInstance[]): Promise<void> {
  await setStorageItem(SERVERS_LIST_KEY, JSON.stringify(servers));
}

export async function persistActiveServerId(
  serverId: string | null
): Promise<void> {
  if (serverId === null) {
    await deleteStorageItem(ACTIVE_SERVER_ID_KEY);
    return;
  }
  await setStorageItem(ACTIVE_SERVER_ID_KEY, serverId);
}
