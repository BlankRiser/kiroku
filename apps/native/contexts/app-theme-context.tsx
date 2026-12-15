import { useMutation, useQuery } from "@tanstack/react-query";
import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useColorScheme } from "react-native";
import { Uniwind } from "uniwind";

import { useServer } from "@/contexts/server-context";
import { syncAppIconForTheme } from "@/lib/app-icon";
import type { ServerAuthClient } from "@/lib/auth-client";
import {
  type ColorMode,
  DEFAULT_THEME_PREFERENCES,
  isColorMode,
  isKirokuTheme,
  type KirokuTheme,
  loadStoredThemePreferences,
  type ResolvedColorMode,
  resolveColorMode,
  saveStoredThemePreferences,
  type ThemePreferences,
  toUniwindThemeName,
} from "@/lib/themes";
import type { ServerOrpc } from "@/utils/orpc";

interface AppThemeContextType {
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
}

const AppThemeContext = createContext<AppThemeContextType | undefined>(
  undefined
);

function ThemeServerSync({
  authClient,
  orpc,
  serverId,
  onHydrateFromServer,
  registerSaveHandler,
  onSyncStateChange,
}: {
  authClient: ServerAuthClient;
  orpc: ServerOrpc;
  serverId: string;
  onHydrateFromServer: (prefs: ThemePreferences) => void;
  registerSaveHandler: (
    handler: ((prefs: ThemePreferences) => void) | null
  ) => void;
  onSyncStateChange: (state: {
    isSyncedWithAccount: boolean;
    isSaving: boolean;
  }) => void;
}) {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const hydratedKeyRef = useRef<string | null>(null);

  const preferencesQuery = useQuery({
    ...orpc.preferences.get.queryOptions(),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const updateMutation = useMutation(orpc.preferences.update.mutationOptions());

  useEffect(() => {
    onSyncStateChange({
      isSyncedWithAccount: Boolean(userId),
      isSaving: updateMutation.isPending,
    });
  }, [userId, updateMutation.isPending, onSyncStateChange]);

  useEffect(() => {
    if (!userId) {
      registerSaveHandler(null);
      return;
    }

    registerSaveHandler((nextPrefs) => {
      updateMutation.mutate(nextPrefs);
    });

    return () => {
      registerSaveHandler(null);
    };
  }, [userId, registerSaveHandler, updateMutation.mutate]);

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
      onHydrateFromServer({ theme: remoteTheme, mode: remoteMode });
    }
  }, [userId, serverId, preferencesQuery.data, onHydrateFromServer]);

  return null;
}

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const { activeServer, authClient, orpc } = useServer();
  const systemScheme = useColorScheme();
  const [preferences, setPreferencesState] = useState<ThemePreferences>(
    DEFAULT_THEME_PREFERENCES
  );
  const [syncState, setSyncState] = useState({
    isSyncedWithAccount: false,
    isSaving: false,
  });

  const saveHandlerRef = useRef<((prefs: ThemePreferences) => void) | null>(
    null
  );
  const hasUserInteractedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadStoredThemePreferences().then((stored) => {
      if (cancelled || hasUserInteractedRef.current) {
        return;
      }
      setPreferencesState(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedMode = useMemo(
    () => resolveColorMode(preferences.mode, systemScheme),
    [preferences.mode, systemScheme]
  );

  const uniwindThemeName = useMemo(
    () => toUniwindThemeName(preferences.theme, resolvedMode),
    [preferences.theme, resolvedMode]
  );

  useEffect(() => {
    Uniwind.setTheme(
      uniwindThemeName as Parameters<typeof Uniwind.setTheme>[0]
    );
  }, [uniwindThemeName]);

  const applyPreferences = useCallback((next: ThemePreferences) => {
    hasUserInteractedRef.current = true;
    setPreferencesState(next);
    saveStoredThemePreferences(next);
    saveHandlerRef.current?.(next);
  }, []);

  const handleHydrateFromServer = useCallback((next: ThemePreferences) => {
    setPreferencesState(next);
    saveStoredThemePreferences(next);
  }, []);

  const registerSaveHandler = useCallback(
    (handler: ((prefs: ThemePreferences) => void) | null) => {
      saveHandlerRef.current = handler;
    },
    []
  );

  const setTheme = useCallback(
    (theme: KirokuTheme) => {
      applyPreferences({ ...preferences, theme });
      syncAppIconForTheme(theme).catch(() => undefined);
    },
    [preferences, applyPreferences]
  );

  const setMode = useCallback(
    (mode: ColorMode) => {
      applyPreferences({ ...preferences, mode });
    },
    [preferences, applyPreferences]
  );

  const toggleTheme = useCallback(() => {
    const nextMode: ColorMode = resolvedMode === "light" ? "dark" : "light";
    applyPreferences({ ...preferences, mode: nextMode });
  }, [preferences, resolvedMode, applyPreferences]);

  const isLight = resolvedMode === "light";
  const isDark = resolvedMode === "dark";

  const value = useMemo<AppThemeContextType>(
    () => ({
      currentTheme: uniwindThemeName,
      theme: preferences.theme,
      mode: preferences.mode,
      resolvedMode,
      preferences,
      isLight,
      isDark,
      isSaving: syncState.isSaving,
      isSyncedWithAccount: syncState.isSyncedWithAccount,
      setTheme,
      setMode,
      setPreferences: applyPreferences,
      toggleTheme,
    }),
    [
      uniwindThemeName,
      preferences,
      resolvedMode,
      isLight,
      isDark,
      syncState.isSaving,
      syncState.isSyncedWithAccount,
      setTheme,
      setMode,
      applyPreferences,
      toggleTheme,
    ]
  );

  return (
    <AppThemeContext.Provider value={value}>
      {activeServer && authClient && orpc ? (
        <ThemeServerSync
          authClient={authClient}
          onHydrateFromServer={handleHydrateFromServer}
          onSyncStateChange={setSyncState}
          orpc={orpc}
          registerSaveHandler={registerSaveHandler}
          serverId={activeServer.id}
        />
      ) : null}
      {children}
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextType {
  const context = useContext(AppThemeContext);
  if (!context) {
    throw new Error("useAppTheme must be used within AppThemeProvider");
  }
  return context;
}
