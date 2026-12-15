import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useServer } from "@/contexts/server-context";
import type { ServerAuthClient } from "@/lib/auth-client";
import { type ServerOrpc, setActivePrivateToken } from "@/utils/orpc";

interface PrivacyContextValue {
  hasPin: boolean;
  isLoading: boolean;
  isUnlocked: boolean;
  lock: () => Promise<void>;
  privateMemoCount: number;
  requestUnlock: () => void;
  setShowPinSheet: (open: boolean) => void;
  setupPin: (pin: string) => Promise<void>;
  showPinSheet: boolean;
  unlock: (pin: string) => Promise<void>;
}

const PrivacyContext = createContext<PrivacyContextValue | undefined>(
  undefined
);

function PrivacyServerSync({
  authClient,
  orpc,
  onStateChange,
  registerActions,
}: {
  authClient: ServerAuthClient;
  orpc: ServerOrpc;
  onStateChange: (state: {
    hasPin: boolean;
    isLoading: boolean;
    isUnlocked: boolean;
    privateMemoCount: number;
  }) => void;
  registerActions: (actions: {
    lock: () => Promise<void>;
    setupPin: (pin: string) => Promise<void>;
    unlock: (pin: string) => Promise<void>;
  }) => void;
}) {
  const { data: session } = authClient.useSession();
  const qc = useQueryClient();
  const isSignedIn = Boolean(session?.user?.id);

  const statusQuery = useQuery({
    ...orpc.privacy.status.queryOptions(),
    enabled: isSignedIn,
    staleTime: 30_000,
  });

  const setupMutation = useMutation(orpc.privacy.setupPin.mutationOptions());
  const unlockMutation = useMutation(orpc.privacy.unlock.mutationOptions());
  const lockMutation = useMutation(orpc.privacy.lock.mutationOptions());

  useEffect(() => {
    onStateChange({
      hasPin: statusQuery.data?.hasPin ?? false,
      isUnlocked: statusQuery.data?.isUnlocked ?? false,
      privateMemoCount: statusQuery.data?.privateMemoCount ?? 0,
      isLoading: isSignedIn && statusQuery.status === "pending",
    });
  }, [isSignedIn, statusQuery.data, statusQuery.status, onStateChange]);

  useEffect(() => {
    registerActions({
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
    });
  }, [lockMutation, orpc, qc, registerActions, setupMutation, unlockMutation]);

  return null;
}

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const { activeServer, authClient, orpc } = useServer();
  const [showPinSheet, setShowPinSheet] = useState(false);
  const [state, setState] = useState({
    hasPin: false,
    isUnlocked: false,
    privateMemoCount: 0,
    isLoading: false,
  });

  const [actions, setActions] = useState<{
    lock: () => Promise<void>;
    setupPin: (pin: string) => Promise<void>;
    unlock: (pin: string) => Promise<void>;
  }>({
    lock: async () => undefined,
    setupPin: async () => undefined,
    unlock: async () => undefined,
  });

  useEffect(() => {
    if (!activeServer) {
      setActivePrivateToken(null);
    }
  }, [activeServer]);

  const requestUnlock = useCallback(() => {
    setShowPinSheet(true);
  }, []);

  const value = useMemo<PrivacyContextValue>(
    () => ({
      ...state,
      showPinSheet,
      setShowPinSheet,
      requestUnlock,
      lock: actions.lock,
      setupPin: actions.setupPin,
      unlock: actions.unlock,
    }),
    [state, showPinSheet, requestUnlock, actions]
  );

  return (
    <PrivacyContext.Provider value={value}>
      {activeServer && authClient && orpc ? (
        <PrivacyServerSync
          authClient={authClient}
          onStateChange={setState}
          orpc={orpc}
          registerActions={setActions}
        />
      ) : null}
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextValue {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error("usePrivacy must be used within PrivacyProvider");
  }
  return context;
}
