import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Container } from "@/components/container";
import { COLOR_MODES, KIROKU_THEMES } from "@/lib/themes";
import { useResponsive } from "@/lib/use-responsive";
import { useServer } from "@/stores/server-store";
import { useAppTheme } from "@/stores/theme-store";

const WHITESPACE_REGEX = /\s+/;

function getInitials(
  name: string | undefined,
  email: string | undefined
): string {
  const source = name?.trim() || email?.trim() || "K";
  const parts = source.split(WHITESPACE_REGEX);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function GroupedSettingsRow({
  icon,
  iconBgColor,
  iconColor,
  title,
  value,
  onPress,
  showDivider = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBgColor: string;
  iconColor: string;
  title: string;
  value?: string;
  onPress: () => void;
  showDivider?: boolean;
}) {
  const mutedColor = useThemeColor("muted");

  return (
    <Pressable
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityRole="button"
      className="min-h-12 flex-row items-center justify-between pl-4 active:opacity-70"
      onPress={onPress}
    >
      <View
        className="mr-3.5 h-7 w-7 items-center justify-center rounded-lg"
        style={{ backgroundColor: iconBgColor }}
      >
        <Ionicons color={iconColor} name={icon} size={17} />
      </View>

      <View
        className={`flex-1 flex-row items-center justify-between py-3.5 pr-4 ${
          showDivider ? "border-border border-b" : ""
        }`}
      >
        <Text className="text-base text-foreground">{title}</Text>
        <View className="flex-row items-center gap-1.5">
          {value ? (
            <Text className="text-muted text-sm" numberOfLines={1}>
              {value}
            </Text>
          ) : null}
          <Ionicons color={mutedColor} name="chevron-forward" size={16} />
        </View>
      </View>
    </Pressable>
  );
}

function ProfileRow({
  userName,
  subtitle,
  initials,
  onPress,
}: {
  userName: string;
  subtitle: string;
  initials: string;
  onPress: () => void;
}) {
  const mutedColor = useThemeColor("muted");

  return (
    <Pressable
      accessibilityHint="Opens account settings"
      accessibilityLabel={`${userName}, ${subtitle}`}
      accessibilityRole="button"
      className="mb-6 flex-row items-center gap-3.5 rounded-2xl border border-border bg-surface p-4 active:opacity-75"
      onPress={onPress}
    >
      <View className="h-14 w-14 items-center justify-center rounded-full bg-accent">
        <Text className="font-semibold text-accent-foreground text-lg">
          {initials}
        </Text>
      </View>
      <View className="flex-1">
        <Text
          className="font-semibold text-foreground text-lg"
          numberOfLines={1}
        >
          {userName}
        </Text>
        <Text className="mt-0.5 text-muted text-xs" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Ionicons color={mutedColor} name="chevron-forward" size={18} />
    </Pressable>
  );
}

export default function SettingsRootScreen() {
  const insets = useSafeAreaInsets();
  const { horizontalPadding } = useResponsive();
  const { theme, mode } = useAppTheme();
  const { activeServer, authClient } = useServer();

  const foregroundColor = useThemeColor("foreground");
  const defaultColor = useThemeColor("default");

  const sessionQuery = authClient?.useSession();
  const user = sessionQuery?.data?.user;

  const activeThemeName =
    KIROKU_THEMES.find((item) => item.id === theme)?.name ?? "Paper";
  const activeModeLabel =
    COLOR_MODES.find((item) => item.id === mode)?.label ?? "Light";
  const appVersion = Constants.expoConfig?.version ?? "0.0.4";

  const handleOpenAccount = useCallback(() => {
    router.push("/(tabs)/settings/account");
  }, []);

  const handleOpenAppearance = useCallback(() => {
    router.push("/(tabs)/settings/appearance");
  }, []);

  const handleOpenMemo = useCallback(() => {
    router.push("/(tabs)/settings/memo");
  }, []);

  const handleOpenIntegrations = useCallback(() => {
    router.push("/(tabs)/settings/integrations");
  }, []);

  const handleOpenServer = useCallback(() => {
    router.push("/(tabs)/settings/server");
  }, []);

  const handleOpenAbout = useCallback(() => {
    router.push("/(tabs)/settings/about");
  }, []);

  const profileSubtitle = user?.email
    ? `${user.email}${activeServer ? ` · ${activeServer.name}` : ""}`
    : (activeServer?.name ?? "Account & Session");

  return (
    <Container
      className="bg-background"
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: horizontalPadding,
        paddingBottom: 112,
      }}
    >
      <Text
        accessibilityRole="header"
        className="mb-5 font-bold text-3xl text-foreground tracking-tight"
      >
        Settings
      </Text>

      <ProfileRow
        initials={getInitials(user?.name, user?.email)}
        onPress={handleOpenAccount}
        subtitle={profileSubtitle}
        userName={user?.name || "Account"}
      />

      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        <GroupedSettingsRow
          icon="server"
          iconBgColor={defaultColor}
          iconColor={foregroundColor}
          onPress={handleOpenServer}
          title="Server"
          value={activeServer?.name ?? "None"}
        />
      </View>

      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        <GroupedSettingsRow
          icon="color-palette"
          iconBgColor={defaultColor}
          iconColor={foregroundColor}
          onPress={handleOpenAppearance}
          showDivider
          title="Appearance"
          value={`${activeThemeName} · ${activeModeLabel}`}
        />
        <GroupedSettingsRow
          icon="document-text"
          iconBgColor={defaultColor}
          iconColor={foregroundColor}
          onPress={handleOpenMemo}
          showDivider
          title="Memo Defaults"
        />
        <GroupedSettingsRow
          icon="extension-puzzle"
          iconBgColor={defaultColor}
          iconColor={foregroundColor}
          onPress={handleOpenIntegrations}
          title="Integrations"
        />
      </View>

      <View className="overflow-hidden rounded-2xl border border-border bg-surface">
        <GroupedSettingsRow
          icon="information-circle"
          iconBgColor={defaultColor}
          iconColor={foregroundColor}
          onPress={handleOpenAbout}
          title="About"
          value={`v${appVersion}`}
        />
      </View>
    </Container>
  );
}
