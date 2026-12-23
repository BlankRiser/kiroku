import { useMutation, useQuery } from "@tanstack/react-query";
import { setBackgroundColorAsync } from "expo-system-ui";
import { useThemeColor } from "heroui-native";
import { useCallback, useEffect, useRef } from "react";
import { Platform, useColorScheme } from "react-native";
import { Uniwind } from "uniwind";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";

import { syncAppIconForTheme } from "@/lib/app-icon";
import type { ServerAuthClient } from "@/lib/auth-client";
import { createMmkvJsonStorage } from "@/lib/mmkv-storage";
import {
  type ColorMode,
  DEFAULT_THEME_PREFERENCES,
  isColorMode,
  isKirokuTheme,
  type KirokuTheme,
  loadStoredThemePreferences,
  type ResolvedColorMode,
  resolveColorMode,
  type ThemePreferences,
  toUniwindThemeName,
} from "@/lib/themes";
import { useServerStore } from "@/stores/server-store";
import type { ServerOrpc } from "@/utils/orpc";

interface PersistedThemeState {
  preferences: ThemePreferences;
}

type SaveHandler = ((prefs: ThemePreferences) => void) | null;

let saveHandler: SaveHandler = null;
let hasUserInteracted = false;

interface ThemeStoreState extends PersistedThemeState {
  hydrateFromServer: (preferences: ThemePreferences) => void;
  isSaving: boolean;
  isSyncedWithAccount: boolean;
  setMode: (mode: ColorMode) => void;
  setPreferences: (preferences: ThemePreferences) => void;
  setSyncState: (state: {
    isSaving: boolean;
    isSyncedWithAccount: boolean;
  }) => void;
  setTheme: (theme: KirokuTheme) => void;
}

export const useThemeStore = create<ThemeStoreState>()(
  persist(
    (set, get) => ({
      preferences: DEFAULT_THEME_PREFERENCES,
      isSaving: false,
      isSyncedWithAccount: false,

      setPreferences: (next) => {
        hasUserInteracted = true;
        set({ preferences: next });
        saveHandler?.(next);
      },

      hydrateFromServer: (next) => {
        set({ preferences: next });
      },

      setTheme: (theme) => {
        hasUserInteracted = true;
        const next = { ...get().preferences, theme };
        set({ preferences: next });
        saveHandler?.(next);
        syncAppIconForTheme(theme).catch(() => undefined);
      },

      setMode: (mode) => {
        hasUserInteracted = true;
        const next = { ...get().preferences, mode };
        set({ preferences: next });
        saveHandler?.(next);
      },

      setSyncState: (syncState) => {
        set(syncState);
      },
    }),
    {
      name: "kiroku.theme",
      storage: createMmkvJsonStorage<PersistedThemeState>(),
      partialize: (state) => ({
        preferences: state.preferences,
      }),
      onRehydrateStorage: () => (state) => {
        if (
          state &&
          state.preferences.theme !== DEFAULT_THEME_PREFERENCES.theme
        ) {
          return;
        }
        // One-time migration from legacy SecureStore if MMKV still has defaults
        loadStoredThemePreferences()
          .then((stored) => {
            if (hasUserInteracted) {
              return;
            }
            if (
              stored.theme !== DEFAULT_THEME_PREFERENCES.theme ||
              stored.mode !== DEFAULT_THEME_PREFERENCES.mode
            ) {
              useThemeStore.setState({ preferences: stored });
            }
          })
          .catch(() => undefined);
      },
    }
  )
);

function ThemeServerSync({
  authClient,
  orpc,
  serverId,
}: {
  authClient: ServerAuthClient;
  orpc: ServerOrpc;
  serverId: string;
}) {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const hydratedKeyRef = useRef<string | null>(null);

  const hydrateFromServer = useThemeStore((state) => state.hydrateFromServer);
  const setSyncState = useThemeStore((state) => state.setSyncState);

  const preferencesQuery = useQuery({
    ...orpc.preferences.get.queryOptions(),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const updateMutation = useMutation(orpc.preferences.update.mutationOptions());

  useEffect(() => {
    setSyncState({
      isSyncedWithAccount: Boolean(userId),
      isSaving: updateMutation.isPending,
    });
  }, [userId, updateMutation.isPending, setSyncState]);

  useEffect(() => {
    if (!userId) {
      saveHandler = null;
      return;
    }

    saveHandler = (nextPrefs) => {
      updateMutation.mutate(nextPrefs);
    };

    return () => {
      saveHandler = null;
    };
  }, [userId, updateMutation.mutate]);

  useEffect(() => {
    if (!(userId && preferencesQuery.data)) {
      return;
    }

    const syncKey = `${serverId}:${userId}`;
    if (hydratedKeyRef.current === syncKey) {
      return;
    }
    hydratedKeyRef.current = syncKey;

    const remoteTheme = preferencesQuery.data.theme;
    const remoteMode = preferencesQuery.data.mode;
    if (isKirokuTheme(remoteTheme) && isColorMode(remoteMode)) {
      hydrateFromServer({ theme: remoteTheme, mode: remoteMode });
    }
  }, [userId, serverId, preferencesQuery.data, hydrateFromServer]);

  return null;
}

export function ThemeSyncManager() {
  const systemScheme = useColorScheme();
  const backgroundColor = useThemeColor("background");
  const preferences = useThemeStore((state) => state.preferences);
  const { activeServer, authClient, orpc } = useServerStore(
    useShallow((state) => ({
      activeServer: state.activeServer,
      authClient: state.authClient,
      orpc: state.orpc,
    }))
  );

  const resolvedMode = resolveColorMode(preferences.mode, systemScheme);
  const uniwindThemeName = toUniwindThemeName(preferences.theme, resolvedMode);

  useEffect(() => {
    Uniwind.setTheme(
      uniwindThemeName as Parameters<typeof Uniwind.setTheme>[0]
    );
  }, [uniwindThemeName]);

  useEffect(() => {
    if (Platform.OS !== "web" && backgroundColor) {
      setBackgroundColorAsync(backgroundColor).catch(() => undefined);
    }
  }, [backgroundColor]);

  if (!(activeServer && authClient && orpc)) {
    return null;
  }

  return (
    <ThemeServerSync
      authClient={authClient}
      orpc={orpc}
      serverId={activeServer.id}
    />
  );
}

export function useAppTheme(): {
  currentTheme: string;
  isDark: boolean;
  isLight: boolean;
  isSaving: boolean;
  isSyncedWithAccount: boolean;
  mode: ColorMode;
  preferences: ThemePreferences;
  resolvedMode: ResolvedColorMode;
  setMode: (mode: ColorMode) => void;
  setPreferences: (preferences: ThemePreferences) => void;
  setTheme: (theme: KirokuTheme) => void;
  theme: KirokuTheme;
  toggleTheme: () => void;
} {
  const systemScheme = useColorScheme();
  const {
    preferences,
    isSaving,
    isSyncedWithAccount,
    setTheme,
    setMode,
    setPreferences,
  } = useThemeStore(
    useShallow((state) => ({
      preferences: state.preferences,
      isSaving: state.isSaving,
      isSyncedWithAccount: state.isSyncedWithAccount,
      setTheme: state.setTheme,
      setMode: state.setMode,
      setPreferences: state.setPreferences,
    }))
  );

  const resolvedMode = resolveColorMode(preferences.mode, systemScheme);
  const uniwindThemeName = toUniwindThemeName(preferences.theme, resolvedMode);

  const toggleTheme = useCallback(() => {
    const nextMode: ColorMode = resolvedMode === "light" ? "dark" : "light";
    setMode(nextMode);
  }, [resolvedMode, setMode]);

  return {
    currentTheme: uniwindThemeName,
    theme: preferences.theme,
    mode: preferences.mode,
    resolvedMode,
    preferences,
    isLight: resolvedMode === "light",
    isDark: resolvedMode === "dark",
    isSaving,
    isSyncedWithAccount,
    setTheme,
    setMode,
    setPreferences,
    toggleTheme,
  };
}
