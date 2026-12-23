import "@/global.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { preventAutoHideAsync } from "expo-splash-screen";
import { HeroUINativeProvider, Spinner, useThemeColor } from "heroui-native";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { AnimatedSplashScreen } from "@/components/animated-splash-screen";
import { ShareIntentHandler } from "@/components/share-intent-handler";

preventAutoHideAsync().catch(() => undefined);

import type { ServerAuthClient } from "@/lib/auth-client";
import { PrivacySyncManager } from "@/stores/privacy-store";
import { useServer, useServerStore } from "@/stores/server-store";
import { ThemeSyncManager } from "@/stores/theme-store";
import { queryClient } from "@/utils/orpc";

export const unstable_settings = {
  anchor: "(tabs)",
};

function ActiveServerRouterGuard({
  authClient,
}: {
  authClient: ServerAuthClient;
}) {
  const { data: session, isPending } = authClient.useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isPending) {
      return;
    }

    const [currentRoute] = segments;
    const isSignedIn = Boolean(session?.user);

    if (!isSignedIn && currentRoute !== "auth" && currentRoute !== "connect") {
      router.replace("/auth");
      return;
    }

    if (isSignedIn && currentRoute === "auth") {
      router.replace("/(tabs)");
    }
  }, [isPending, session?.user, segments, router]);

  return null;
}

function StackLayout() {
  const { activeServer, authClient, isHydrated } = useServer();
  const segments = useSegments();
  const router = useRouter();
  const foregroundColor = useThemeColor("foreground");
  const backgroundColor = useThemeColor("background");

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (!activeServer && segments[0] !== "connect") {
      router.replace("/connect");
    }
  }, [isHydrated, activeServer, segments, router]);

  if (!isHydrated) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Spinner color="default" size="lg" />
      </View>
    );
  }

  return (
    <>
      {activeServer && authClient ? (
        <ActiveServerRouterGuard authClient={authClient} />
      ) : null}
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor },
          headerTintColor: foregroundColor,
          headerStyle: { backgroundColor },
          headerTitleStyle: {
            fontWeight: "600",
            color: foregroundColor,
          },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="connect"
          options={{
            title: "Servers",
            headerShown: Boolean(activeServer),
          }}
        />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen
          name="modal"
          options={{ title: "Modal", presentation: "modal" }}
        />
      </Stack>
    </>
  );
}

function RootContent() {
  const isHydrated = useServerStore((state) => state.isHydrated);

  return (
    <>
      <ThemeSyncManager />
      <PrivacySyncManager />
      <ShareIntentHandler />
      <StackLayout />
      <AnimatedSplashScreen isReady={isHydrated} />
    </>
  );
}

export default function Layout() {
  return (
    <ShareIntentProvider>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <KeyboardProvider>
            <HeroUINativeProvider>
              <RootContent />
            </HeroUINativeProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ShareIntentProvider>
  );
}
