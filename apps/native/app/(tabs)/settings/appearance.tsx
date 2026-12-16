import { Ionicons } from "@expo/vector-icons";
import { selectionAsync } from "expo-haptics";
import { useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { useAppTheme } from "@/contexts/app-theme-context";
import {
  COLOR_MODES,
  type ColorMode,
  KIROKU_THEMES,
  type KirokuTheme,
  type NativeThemeDefinition,
  type ResolvedColorMode,
} from "@/lib/themes";
import { useResponsive } from "@/lib/use-responsive";

function triggerSelectionHaptic() {
  if (Platform.OS === "ios" || Platform.OS === "android") {
    selectionAsync();
  }
}

function ModeOption({
  id,
  label,
  isSelected,
  onSelect,
}: {
  id: ColorMode;
  label: string;
  isSelected: boolean;
  onSelect: (mode: ColorMode) => void;
}) {
  const foregroundColor = useThemeColor("foreground");
  const accentForegroundColor = useThemeColor("accent-foreground");
  const mutedColor = useThemeColor("muted");

  let iconName: keyof typeof Ionicons.glyphMap = "contrast-outline";
  if (id === "light") {
    iconName = "sunny-outline";
  } else if (id === "dark") {
    iconName = "moon-outline";
  }

  const handlePress = useCallback(() => {
    triggerSelectionHaptic();
    onSelect(id);
  }, [id, onSelect]);

  return (
    <Pressable
      accessibilityLabel={`${label} mode`}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      className={`min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2.5 ${
        isSelected ? "bg-accent" : "bg-transparent"
      }`}
      onPress={handlePress}
    >
      <Ionicons
        color={isSelected ? accentForegroundColor : mutedColor}
        name={iconName}
        size={16}
      />
      <Text
        className={`font-medium text-sm ${
          isSelected ? "text-accent-foreground" : "text-foreground"
        }`}
        style={isSelected ? undefined : { color: foregroundColor }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ThemePaletteCard({
  item,
  resolvedMode,
  isSelected,
  columnClassName,
  onSelect,
}: {
  item: NativeThemeDefinition;
  resolvedMode: ResolvedColorMode;
  isSelected: boolean;
  columnClassName: string;
  onSelect: (theme: KirokuTheme) => void;
}) {
  const accentColor = useThemeColor("accent");
  const accentForegroundColor = useThemeColor("accent-foreground");
  const swatch = resolvedMode === "dark" ? item.dark : item.light;

  const handlePress = useCallback(() => {
    triggerSelectionHaptic();
    onSelect(item.id);
  }, [item.id, onSelect]);

  return (
    <View className={`${columnClassName} p-1.5`}>
      <Pressable
        accessibilityLabel={`${item.name} theme, ${item.accentLabel}`}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
        className={`overflow-hidden rounded-xl border bg-surface active:opacity-80 ${
          isSelected ? "border-accent" : "border-border"
        }`}
        onPress={handlePress}
        style={
          isSelected
            ? { borderColor: accentColor, borderWidth: 2 }
            : { borderWidth: 1 }
        }
      >
        <View
          className="p-3"
          style={{
            backgroundColor: swatch.background,
            borderBottomColor: swatch.border,
            borderBottomWidth: 1,
          }}
        >
          <View className="mb-2.5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <View
                className="h-3 w-3 rounded-full"
                style={{
                  backgroundColor: item.light.background,
                  borderColor: item.light.border,
                  borderWidth: 1,
                }}
              />
              <View
                className="h-3 w-3 rounded-full"
                style={{
                  backgroundColor: item.dark.background,
                  borderColor: item.dark.border,
                  borderWidth: 1,
                }}
              />
            </View>
            <View
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: swatch.accent }}
            />
          </View>

          <View
            className="rounded-md p-2"
            style={{
              backgroundColor: swatch.surface,
              borderColor: swatch.border,
              borderWidth: 1,
            }}
          >
            <View
              className="mb-1.5 h-1.5 w-10 rounded-full"
              style={{ backgroundColor: swatch.foreground, opacity: 0.85 }}
            />
            <View
              className="h-1.5 w-14 rounded-full"
              style={{ backgroundColor: swatch.accent, opacity: 0.7 }}
            />
          </View>
        </View>

        <View className="flex-row items-center justify-between gap-2 px-3 py-2.5">
          <View className="flex-1">
            <Text
              className="font-medium text-foreground text-sm"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            <Text className="text-muted text-xs" numberOfLines={1}>
              {item.accentLabel}
            </Text>
          </View>
          {isSelected ? (
            <View className="h-5 w-5 items-center justify-center rounded-full bg-accent">
              <Ionicons
                color={accentForegroundColor}
                name="checkmark"
                size={13}
              />
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

export default function AppearanceSettingsScreen() {
  const { isTablet, isLargeTablet, horizontalPadding } = useResponsive();
  const {
    theme,
    mode,
    resolvedMode,
    setTheme,
    setMode,
    isSaving,
    isSyncedWithAccount,
  } = useAppTheme();

  let columnClassName = "w-1/2";
  if (isLargeTablet) {
    columnClassName = "w-1/4";
  } else if (isTablet) {
    columnClassName = "w-1/3";
  }

  let syncText = "Saved locally on this device";
  if (isSyncedWithAccount) {
    syncText = isSaving
      ? "Saving to your account..."
      : "Synced with your account";
  }

  return (
    <Container
      contentContainerStyle={{
        padding: horizontalPadding,
        paddingBottom: 112,
      }}
    >
      <View className="mb-5">
        <Text
          accessibilityRole="header"
          className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
        >
          Color Mode
        </Text>
        <View
          accessibilityRole="radiogroup"
          className="flex-row rounded-xl border border-border bg-surface p-1"
        >
          {COLOR_MODES.map((item) => (
            <ModeOption
              id={item.id}
              isSelected={mode === item.id}
              key={item.id}
              label={item.label}
              onSelect={setMode}
            />
          ))}
        </View>
      </View>

      <View className="mb-4">
        <View className="mb-2 flex-row items-center justify-between px-1">
          <Text
            accessibilityRole="header"
            className="font-medium text-muted text-xs uppercase tracking-wider"
          >
            Theme Palette
          </Text>
          <Text className="text-muted text-xs">{syncText}</Text>
        </View>

        <View
          accessibilityRole="radiogroup"
          className="-mx-1.5 flex-row flex-wrap"
        >
          {KIROKU_THEMES.map((item) => (
            <ThemePaletteCard
              columnClassName={columnClassName}
              isSelected={theme === item.id}
              item={item}
              key={item.id}
              onSelect={setTheme}
              resolvedMode={resolvedMode}
            />
          ))}
        </View>
      </View>
    </Container>
  );
}
