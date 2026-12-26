import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Linking, Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { COLOR_MODES, KIROKU_THEMES } from "@/lib/themes";
import { useServer } from "@/stores/server-store";
import { useAppTheme } from "@/stores/theme-store";

interface StorageInfoResponse {
  bucket: string;
  bucketUrl: string | null;
  provider: "s3" | "local";
}

function InfoRow({
  label,
  value,
  showDivider = false,
}: {
  label: string;
  value: string;
  showDivider?: boolean;
}) {
  return (
    <View
      className={`flex-row items-center justify-between gap-4 px-4 py-3 ${
        showDivider ? "border-border border-b" : ""
      }`}
    >
      <Text className="text-muted text-sm">{label}</Text>
      <Text className="font-medium text-foreground text-sm" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export default function AboutSettingsScreen() {
  const { activeServer } = useServer();
  const { theme, mode, isSyncedWithAccount } = useAppTheme();

  const serverUrl = activeServer?.url ?? "";

  const storageInfoQuery = useQuery({
    queryKey: ["server", "storage-info", serverUrl],
    enabled: Boolean(serverUrl),
    staleTime: 60_000,
    queryFn: async () => {
      const { fetch } = await import("expo/fetch");
      const response = await fetch(`${serverUrl}/api/storage-info`);
      if (!response.ok) {
        throw new Error("Could not load storage info");
      }
      return (await response.json()) as StorageInfoResponse;
    },
  });

  const appVersion = Constants.expoConfig?.version ?? "0.0.4";
  const themeLabel =
    KIROKU_THEMES.find((item) => item.id === theme)?.name ?? theme;
  const modeLabel = COLOR_MODES.find((item) => item.id === mode)?.label ?? mode;

  let storageProviderText = "Loading...";
  if (storageInfoQuery.isError) {
    storageProviderText = "Unavailable";
  } else if (storageInfoQuery.data) {
    storageProviderText =
      storageInfoQuery.data.provider === "s3" ? "S3-compatible" : "Local disk";
  }

  return (
    <Container className="p-5" contentContainerStyle={{ paddingBottom: 112 }}>
      <View className="mb-5">
        <Text className="font-semibold text-foreground text-xl">Kiroku</Text>
        <Text className="mt-1 text-muted text-sm">
          Personal workspace for memos, to-dos, link previews, and private PIN
          protection.
        </Text>
      </View>

      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Application
      </Text>
      <View className="mb-6 overflow-hidden rounded-xl border border-border bg-surface">
        <InfoRow label="App Version" showDivider value={appVersion} />
        <InfoRow
          label="Appearance"
          showDivider
          value={`${themeLabel} · ${modeLabel}`}
        />
        <InfoRow
          label="Preferences Sync"
          value={isSyncedWithAccount ? "Synced with account" : "Local only"}
        />
      </View>

      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Server
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-surface">
        <InfoRow
          label="Instance"
          showDivider
          value={activeServer?.name ?? "None"}
        />
        <InfoRow label="Media Storage" value={storageProviderText} />
      </View>

      <Text
        accessibilityRole="header"
        className="mt-6 mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Legal
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-surface">
        <Pressable
          accessibilityRole="link"
          className="min-h-12 justify-center border-border border-b px-4 py-3 active:opacity-70"
          onPress={() =>
            void Linking.openURL("https://kiroku.ram.codes/privacy/")
          }
        >
          <Text className="font-medium text-foreground text-sm">
            Privacy Policy
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          className="min-h-12 justify-center px-4 py-3 active:opacity-70"
          onPress={() =>
            void Linking.openURL("https://kiroku.ram.codes/account-deletion/")
          }
        >
          <Text className="font-medium text-foreground text-sm">
            Account Deletion Help
          </Text>
        </Pressable>
      </View>
    </Container>
  );
}
