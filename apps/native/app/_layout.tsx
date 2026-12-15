import "@/global.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { HeroUINativeProvider, Spinner } from "heroui-native";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ShareIntentHandler } from "@/components/share-intent-handler";
import { AppThemeProvider } from "@/contexts/app-theme-context";
import { PrivacyProvider } from "@/contexts/privacy-context";
import { ServerProvider, useServer } from "@/contexts/server-context";
import type { ServerAuthClient } from "@/lib/auth-client";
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
      <Stack screenOptions={{}}>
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

export default function Layout() {
  return (
    <ShareIntentProvider>
      <QueryClientProvider client={queryClient}>
        <ServerProvider>
          <PrivacyProvider>
            <GestureHandlerRootView style={{ flex: 1 }}>
              <KeyboardProvider>
                <AppThemeProvider>
                  <HeroUINativeProvider>
                    <ShareIntentHandler />
                    <StackLayout />
                  </HeroUINativeProvider>
                </AppThemeProvider>
              </KeyboardProvider>
            </GestureHandlerRootView>
          </PrivacyProvider>
        </ServerProvider>
      </QueryClientProvider>
    </ShareIntentProvider>
  );
}
