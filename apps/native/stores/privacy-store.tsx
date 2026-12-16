import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

import type { ServerAuthClient } from "@/lib/auth-client";
import { useServerStore } from "@/stores/server-store";
import { type ServerOrpc, setActivePrivateToken } from "@/utils/orpc";

interface PrivacyActions {
  lock: () => Promise<void>;
  setupPin: (pin: string) => Promise<void>;
  unlock: (pin: string) => Promise<void>;
}

const DEFAULT_ACTIONS: PrivacyActions = {
  lock: async () => undefined,
  setupPin: async () => undefined,
  unlock: async () => undefined,
};

let privacyActions: PrivacyActions = DEFAULT_ACTIONS;

interface PrivacyStoreState {
  hasPin: boolean;
  isLoading: boolean;
  isUnlocked: boolean;
  lock: () => Promise<void>;
  privateMemoCount: number;
  requestUnlock: () => void;
  setServerState: (state: {
    hasPin: boolean;
    isLoading: boolean;
    isUnlocked: boolean;
    privateMemoCount: number;
  }) => void;
  setShowPinSheet: (open: boolean) => void;
  setupPin: (pin: string) => Promise<void>;
  showPinSheet: boolean;
  unlock: (pin: string) => Promise<void>;
}

export const usePrivacyStore = create<PrivacyStoreState>()((set) => ({
  hasPin: false,
  isUnlocked: false,
  privateMemoCount: 0,
  isLoading: false,
  showPinSheet: false,

  setShowPinSheet: (open) => {
    set({ showPinSheet: open });
  },

  requestUnlock: () => {
    set({ showPinSheet: true });
  },

  setServerState: (serverState) => {
    set(serverState);
  },

  lock: () => privacyActions.lock(),
  setupPin: (pin) => privacyActions.setupPin(pin),
  unlock: (pin) => privacyActions.unlock(pin),
}));

function PrivacyServerSync({
  authClient,
  orpc,
}: {
  authClient: ServerAuthClient;
  orpc: ServerOrpc;
}) {
  const { data: session } = authClient.useSession();
  const qc = useQueryClient();
  const isSignedIn = Boolean(session?.user?.id);
  const setServerState = usePrivacyStore((state) => state.setServerState);

  const statusQuery = useQuery({
    ...orpc.privacy.status.queryOptions(),
    enabled: isSignedIn,
    staleTime: 30_000,
  });

  const setupMutation = useMutation(orpc.privacy.setupPin.mutationOptions());
  const unlockMutation = useMutation(orpc.privacy.unlock.mutationOptions());
  const lockMutation = useMutation(orpc.privacy.lock.mutationOptions());

  useEffect(() => {
    setServerState({
      hasPin: statusQuery.data?.hasPin ?? false,
      isUnlocked: statusQuery.data?.isUnlocked ?? false,
      privateMemoCount: statusQuery.data?.privateMemoCount ?? 0,
      isLoading: isSignedIn && statusQuery.status === "pending",
    });
  }, [isSignedIn, statusQuery.data, statusQuery.status, setServerState]);

  useEffect(() => {
    privacyActions = {
      setupPin: async (pin: string) => {
        await setupMutation.mutateAsync({ pin });
        await qc.invalidateQueries({
          queryKey: orpc.privacy.status.queryKey(),
        });
      },
      unlock: async (pin: string) => {
        const result = await unlockMutation.mutateAsync({ pin });
        const token =
          typeof result === "object" &&
          result !== null &&
          "token" in result &&
          typeof (result as { token?: unknown }).token === "string"
            ? (result as { token: string }).token
            : null;
        if (token) {
          setActivePrivateToken(token);
        }
        await Promise.all([
          qc.invalidateQueries({ queryKey: orpc.privacy.status.queryKey() }),
          qc.invalidateQueries({
            queryKey: orpc.memos.list.queryKey({ input: {} }),
          }),
          qc.invalidateQueries(),
        ]);
      },
      lock: async () => {
        setActivePrivateToken(null);
        await lockMutation.mutateAsync({});
        await qc.invalidateQueries();
      },
    };

    return () => {
      privacyActions = DEFAULT_ACTIONS;
    };
  }, [lockMutation, orpc, qc, setupMutation, unlockMutation]);

  return null;
}

export function PrivacySyncManager() {
  const { activeServer, authClient, orpc } = useServerStore(
    useShallow((state) => ({
      activeServer: state.activeServer,
      authClient: state.authClient,
      orpc: state.orpc,
    }))
  );

  useEffect(() => {
    if (!activeServer) {
      setActivePrivateToken(null);
    }
  }, [activeServer]);

  if (!(activeServer && authClient && orpc)) {
    return null;
  }

  return <PrivacyServerSync authClient={authClient} orpc={orpc} />;
}

export function usePrivacy() {
  return usePrivacyStore(
    useShallow((state) => ({
      hasPin: state.hasPin,
      isLoading: state.isLoading,
      isUnlocked: state.isUnlocked,
      lock: state.lock,
      privateMemoCount: state.privateMemoCount,
      requestUnlock: state.requestUnlock,
      setShowPinSheet: state.setShowPinSheet,
      setupPin: state.setupPin,
      showPinSheet: state.showPinSheet,
      unlock: state.unlock,
    }))
  );
}
