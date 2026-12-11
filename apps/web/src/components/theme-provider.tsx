import {
  applyTheme,
  type ColorMode,
  DEFAULT_THEME_PREFERENCES,
  type KirokuTheme,
  parseStoredThemePreferences,
  readStoredThemePreferences,
  resolveColorMode,
  THEME_STORAGE_KEY,
  THEME_USER_STORAGE_KEY,
  type ThemePreferences,
  writeStoredThemePreferences,
} from "@kiroku/ui/lib/theme";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

interface ThemeContextValue {
  isSaving: boolean;
  isSyncedWithAccount: boolean;
  mode: ColorMode;
  preferences: ThemePreferences;
  resolvedMode: "light" | "dark";
  setMode: (mode: ColorMode) => void;
  setPreferences: (preferences: ThemePreferences) => void;
  setTheme: (theme: KirokuTheme) => void;
  theme: KirokuTheme;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readStoredUserId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(THEME_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredUserId(userId: string): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(THEME_USER_STORAGE_KEY, userId);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  const [preferences, setPreferencesState] = useState<ThemePreferences>(() =>
    readStoredThemePreferences()
  );
  const [resolvedMode, setResolvedMode] = useState<"light" | "dark">(() =>
    resolveColorMode(readStoredThemePreferences().mode)
  );

  const preferencesRef = useRef<ThemePreferences>(preferences);
  preferencesRef.current = preferences;

  const hydratedUserIdRef = useRef<string | null>(null);

  const preferencesQueryKey = useMemo(
    () => ["preferences", "get", userId] as const,
    [userId]
  );

  const preferencesQuery = useQuery({
    ...orpc.preferences.get.queryOptions({
      queryKey: preferencesQueryKey,
    }),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const updateMutation = useMutation({
    ...orpc.preferences.update.mutationOptions(),
    onSuccess: (saved) => {
      if (userId) {
        queryClient.setQueryData(preferencesQueryKey, saved);
      }
    },
    onError: () => {
      toast.error("Could not save appearance preferences to your account.");
    },
  });

  const applyAndStore = useCallback((next: ThemePreferences) => {
    preferencesRef.current = next;
    setPreferencesState(next);
    setResolvedMode(applyTheme(next));
    writeStoredThemePreferences(next);
  }, []);

  // Apply theme on mount and whenever preferences change
  useEffect(() => {
    setResolvedMode(applyTheme(preferences));
    writeStoredThemePreferences(preferences);
  }, [preferences]);

  // Listen to OS color scheme changes when mode is "system"
  useEffect(() => {
    if (preferences.mode !== "system" || typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      setResolvedMode(applyTheme(preferencesRef.current));
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, [preferences.mode]);

  // Sync changes across browser tabs
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }

      const next = parseStoredThemePreferences(event.newValue);
      preferencesRef.current = next;
      setPreferencesState(next);
      setResolvedMode(applyTheme(next));
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Reset hydration tracking on sign-out / user switch
  useEffect(() => {
    if (!userId) {
      hydratedUserIdRef.current = null;
    }
  }, [userId]);

  // Hydrate per-user preferences from the database once per signed-in user
  useEffect(() => {
    if (!(userId && preferencesQuery.data)) {
      return;
    }

    if (hydratedUserIdRef.current === userId) {
      return;
    }

    hydratedUserIdRef.current = userId;
    const previousUserId = readStoredUserId();
    writeStoredUserId(userId);

    const remote = preferencesQuery.data;
    if (remote.persisted) {
      applyAndStore({ theme: remote.theme, mode: remote.mode });
      return;
    }

    // New user with no saved preferences yet: isolate from any prior user on this device
    if (previousUserId && previousUserId !== userId) {
      applyAndStore(DEFAULT_THEME_PREFERENCES);
      return;
    }

    // If an anonymous user customized the theme before signing in for the first time, persist it
    const { current } = preferencesRef;
    if (
      current.theme !== DEFAULT_THEME_PREFERENCES.theme ||
      current.mode !== DEFAULT_THEME_PREFERENCES.mode
    ) {
      updateMutation.mutate(current);
    }
  }, [applyAndStore, preferencesQuery.data, updateMutation, userId]);

  const setPreferences = useCallback(
    (next: ThemePreferences) => {
      applyAndStore(next);

      if (userId) {
        hydratedUserIdRef.current = userId;
        queryClient.setQueryData(preferencesQueryKey, {
          ...next,
          persisted: true,
        });
        updateMutation.mutate(next);
      }
    },
    [applyAndStore, preferencesQueryKey, queryClient, updateMutation, userId]
  );

  const setTheme = useCallback(
    (theme: KirokuTheme) => {
      setPreferences({
        ...preferencesRef.current,
        theme,
      });
    },
    [setPreferences]
  );

  const setMode = useCallback(
    (mode: ColorMode) => {
      setPreferences({
        ...preferencesRef.current,
        mode,
      });
    },
    [setPreferences]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: preferences.theme,
      mode: preferences.mode,
      resolvedMode,
      preferences,
      setTheme,
      setMode,
      setPreferences,
      isSaving: updateMutation.isPending,
      isSyncedWithAccount: Boolean(userId),
    }),
    [
      preferences,
      resolvedMode,
      setMode,
      setPreferences,
      setTheme,
      updateMutation.isPending,
      userId,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
