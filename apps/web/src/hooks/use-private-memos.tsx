import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { refreshMemosForPrivacyChange } from "@/lib/collections";
import {
  clearPrivateUnlockToken,
  getPrivateUnlockToken,
  setPrivateUnlockToken,
} from "@/lib/private-unlock-token";
import { client, orpc } from "@/utils/orpc";

export type PinDialogMode = "setup" | "unlock" | null;

interface PrivateMemosContextValue {
  closePinDialog: () => void;
  ensurePinReady: () => Promise<boolean>;
  hasPin: boolean;
  isLoadingStatus: boolean;
  isSignedIn: boolean;
  isUnlocked: boolean;
  lockPrivateView: () => Promise<void>;
  pinDialogMode: PinDialogMode;
  privateMemoCount: number;
  requestUnlock: () => Promise<boolean>;
  resetPin: (newPin: string) => Promise<void>;
  resolveActivePinDialog: (success: boolean) => void;
  setupPin: (pin: string) => Promise<void>;
  toggleGlobalPrivateView: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<void>;
}

const PrivateMemosContext = createContext<PrivateMemosContextValue | undefined>(
  undefined
);

export function PrivateMemosProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const queryClient = useQueryClient();

  const [pinDialogMode, setPinDialogMode] = useState<PinDialogMode>(null);
  const [hasLocalToken, setHasLocalToken] = useState(() =>
    Boolean(getPrivateUnlockToken())
  );
  const isPrivacyTransitioningRef = useRef<boolean>(false);
  const pendingResolverRef = useRef<((confirmed: boolean) => void) | null>(
    null
  );

  const statusQuery = useQuery({
    ...orpc.privacy.status.queryOptions(),
    enabled: isSignedIn,
    staleTime: 15_000,
  });

  const hasPin = Boolean(isSignedIn && statusQuery.data?.hasPin);
  const isUnlocked = Boolean(isSignedIn && statusQuery.data?.isUnlocked);
  const privateMemoCount = isSignedIn
    ? (statusQuery.data?.privateMemoCount ?? 0)
    : 0;
  const prevUnlockedRef = useRef<boolean | null>(null);

  // Clear local unlock token if user signs out
  useEffect(() => {
    if (!isSignedIn && hasLocalToken) {
      clearPrivateUnlockToken();
      setHasLocalToken(false);
    }
  }, [hasLocalToken, isSignedIn]);

  // Sync memos when server-persisted visibility changes (e.g. toggled on another device)
  useEffect(() => {
    if (isPrivacyTransitioningRef.current || statusQuery.data === undefined) {
      return;
    }
    const prev = prevUnlockedRef.current;
    prevUnlockedRef.current = isUnlocked;
    if (prev !== null && prev !== isUnlocked) {
      refreshMemosForPrivacyChange().catch(() => undefined);
    }
  }, [isUnlocked, statusQuery.data]);

  // Drop stale local token if server rejects it (e.g. PIN was reset elsewhere or expired)
  useEffect(() => {
    if (isPrivacyTransitioningRef.current || statusQuery.isFetching) {
      return;
    }
    if (
      isSignedIn &&
      statusQuery.data &&
      !statusQuery.data.isUnlocked &&
      hasLocalToken
    ) {
      clearPrivateUnlockToken();
      setHasLocalToken(false);
    }
  }, [hasLocalToken, isSignedIn, statusQuery.data, statusQuery.isFetching]);

  const resolveActivePinDialog = useCallback((success: boolean) => {
    const resolver = pendingResolverRef.current;
    pendingResolverRef.current = null;
    setPinDialogMode(null);
    if (resolver) {
      resolver(success);
    }
  }, []);

  const closePinDialog = useCallback(() => {
    resolveActivePinDialog(false);
  }, [resolveActivePinDialog]);

  const openDialogForResult = useCallback(
    (mode: Exclude<PinDialogMode, null>): Promise<boolean> => {
      if (pendingResolverRef.current) {
        pendingResolverRef.current(false);
      }
      return new Promise<boolean>((resolve) => {
        pendingResolverRef.current = resolve;
        setPinDialogMode(mode);
      });
    },
    []
  );

  const invalidatePrivacyAndMemos = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.privacy.status.key(),
    });
    await statusQuery.refetch();
  }, [queryClient, statusQuery]);

  const setupPin = useCallback(
    async (pin: string) => {
      await client.privacy.setupPin({ pin });
      await invalidatePrivacyAndMemos();
    },
    [invalidatePrivacyAndMemos]
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      isPrivacyTransitioningRef.current = true;
      try {
        const result = await client.privacy.unlock({ pin });
        setPrivateUnlockToken(result.token);
        queryClient.setQueryData(
          orpc.privacy.status.queryOptions().queryKey,
          (prev) =>
            prev
              ? {
                  ...prev,
                  hasPin: true,
                  isUnlocked: true,
                }
              : prev
        );
        setHasLocalToken(true);
        prevUnlockedRef.current = true;
        await invalidatePrivacyAndMemos();
        await refreshMemosForPrivacyChange();
      } finally {
        isPrivacyTransitioningRef.current = false;
      }
    },
    [invalidatePrivacyAndMemos, queryClient]
  );

  const lockPrivateView = useCallback(async () => {
    isPrivacyTransitioningRef.current = true;
    try {
      await client.privacy.lock();
      clearPrivateUnlockToken();
      setHasLocalToken(false);
      prevUnlockedRef.current = false;
      queryClient.setQueryData(
        orpc.privacy.status.queryOptions().queryKey,
        (prev) =>
          prev
            ? {
                ...prev,
                isUnlocked: false,
              }
            : prev
      );
      await invalidatePrivacyAndMemos();
      await refreshMemosForPrivacyChange();
      toast.success("Private memos locked");
    } finally {
      isPrivacyTransitioningRef.current = false;
    }
  }, [invalidatePrivacyAndMemos, queryClient]);

  const resetPin = useCallback(
    async (newPin: string) => {
      isPrivacyTransitioningRef.current = true;
      try {
        await client.privacy.resetPin({ newPin });
        clearPrivateUnlockToken();
        setHasLocalToken(false);
        await invalidatePrivacyAndMemos();
        await refreshMemosForPrivacyChange();
      } finally {
        isPrivacyTransitioningRef.current = false;
      }
    },
    [invalidatePrivacyAndMemos]
  );

  const ensurePinReady = useCallback((): Promise<boolean> => {
    if (!isSignedIn) {
      toast.error("Sign in to use private memos");
      return Promise.resolve(false);
    }
    if (hasPin) {
      return Promise.resolve(true);
    }
    return openDialogForResult("setup");
  }, [hasPin, isSignedIn, openDialogForResult]);

  const requestUnlock = useCallback((): Promise<boolean> => {
    if (!isSignedIn) {
      toast.error("Sign in to unlock private memos");
      return Promise.resolve(false);
    }
    if (!hasPin) {
      return openDialogForResult("setup");
    }
    if (isUnlocked) {
      return Promise.resolve(true);
    }
    return openDialogForResult("unlock");
  }, [hasPin, isSignedIn, isUnlocked, openDialogForResult]);

  const toggleGlobalPrivateView = useCallback(async () => {
    if (!isSignedIn) {
      toast.error("Sign in to view private memos");
      return;
    }
    if (isUnlocked) {
      await lockPrivateView();
      return;
    }
    await requestUnlock();
  }, [isSignedIn, isUnlocked, lockPrivateView, requestUnlock]);

  const value = useMemo<PrivateMemosContextValue>(
    () => ({
      isSignedIn,
      hasPin,
      isUnlocked,
      privateMemoCount,
      isLoadingStatus: statusQuery.isLoading,
      pinDialogMode,
      closePinDialog,
      resolveActivePinDialog,
      ensurePinReady,
      requestUnlock,
      toggleGlobalPrivateView,
      lockPrivateView,
      setupPin,
      unlockWithPin,
      resetPin,
    }),
    [
      closePinDialog,
      ensurePinReady,
      hasPin,
      isSignedIn,
      isUnlocked,
      lockPrivateView,
      pinDialogMode,
      privateMemoCount,
      requestUnlock,
      resetPin,
      resolveActivePinDialog,
      setupPin,
      statusQuery.isLoading,
      toggleGlobalPrivateView,
      unlockWithPin,
    ]
  );

  return (
    <PrivateMemosContext.Provider value={value}>
      {children}
    </PrivateMemosContext.Provider>
  );
}

export function usePrivateMemos(): PrivateMemosContextValue {
  const ctx = useContext(PrivateMemosContext);
  if (!ctx) {
    throw new Error("usePrivateMemos must be used inside PrivateMemosProvider");
  }
  return ctx;
}
