import { Ionicons } from "@expo/vector-icons";
import { selectionAsync } from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import { useThemeColor } from "heroui-native";
import type { ComponentProps } from "react";
import { useCallback, useState } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CSS_EASE_OUT } from "@/lib/animation-worklets";

import { emitOpenMemoComposer } from "@/lib/memo-compose-events";
import { emitOpenTodoComposer } from "@/lib/todo-compose-events";
import { useResponsive } from "@/lib/use-responsive";
import { useBottomChrome } from "@/stores/bottom-chrome-store";

type RouterTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

interface TabRouteInfo {
  key: string;
  name: string;
}

const TAB_ROUTES: Record<
  string,
  {
    active: keyof typeof Ionicons.glyphMap;
    href: "/(tabs)" | "/(tabs)/tasks" | "/(tabs)/settings";
    inactive: keyof typeof Ionicons.glyphMap;
    label: string;
  }
> = {
  index: {
    active: "chatbubble-ellipses",
    inactive: "chatbubble-ellipses-outline",
    label: "Memos",
    href: "/(tabs)",
  },
  tasks: {
    active: "checkmark-circle",
    inactive: "checkmark-circle-outline",
    label: "Tasks",
    href: "/(tabs)/tasks",
  },
  settings: {
    active: "person-circle",
    inactive: "person-circle-outline",
    label: "Settings",
    href: "/(tabs)/settings",
  },
};

function FloatingTabItem({
  route,
  isFocused,
  showLabel,
  onNavigate,
}: {
  route: TabRouteInfo;
  isFocused: boolean;
  showLabel: boolean;
  onNavigate: (href: "/(tabs)" | "/(tabs)/tasks" | "/(tabs)/settings") => void;
}) {
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");

  const meta = TAB_ROUTES[route.name] ?? {
    active: "ellipse",
    inactive: "ellipse-outline",
    label: route.name,
    href: "/(tabs)" as const,
  };

  const handlePress = useCallback(() => {
    if (isFocused) {
      return;
    }
    if (Platform.OS === "ios" || Platform.OS === "android") {
      selectionAsync();
    }
    onNavigate(meta.href);
  }, [isFocused, meta.href, onNavigate]);

  return (
    <Pressable
      accessibilityLabel={meta.label}
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full px-2 ${
        isFocused ? "bg-default" : "bg-transparent"
      }`}
      onPress={handlePress}
    >
      <Ionicons
        color={isFocused ? foregroundColor : mutedColor}
        name={isFocused ? meta.active : meta.inactive}
        size={22}
      />
      {showLabel ? (
        <Text
          className={`font-medium text-sm ${
            isFocused ? "text-foreground" : "text-muted"
          }`}
          numberOfLines={1}
        >
          {meta.label}
        </Text>
      ) : null}
    </Pressable>
  );
}

function FloatingPillTabBar({ state }: RouterTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const accentForegroundColor = useThemeColor("accent-foreground");
  const { chromeProgress, isChromeVisible, setTabBarRowHeight, showChrome } =
    useBottomChrome();
  const { isTablet } = useResponsive();
  const reducedMotion = useReducedMotion();
  const [isComposePressed, setIsComposePressed] = useState(false);

  const handleComposePressIn = useCallback(() => {
    setIsComposePressed(true);
  }, []);

  const handleComposePressOut = useCallback(() => {
    setIsComposePressed(false);
  }, []);

  const handleRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height);
      if (nextHeight > 0) {
        setTabBarRowHeight(nextHeight);
      }
    },
    [setTabBarRowHeight]
  );

  const activeRouteName = state.routes[state.index]?.name;

  const animatedStyle = useAnimatedStyle(() => {
    const progress = chromeProgress.get();
    return {
      opacity: progress,
      transform: [{ translateY: reducedMotion ? 0 : (1 - progress) * 110 }],
    };
  });

  const handleNavigate = useCallback(
    (href: "/(tabs)" | "/(tabs)/tasks" | "/(tabs)/settings") => {
      showChrome();
      router.navigate(href);
    },
    [router, showChrome]
  );

  const handleComposePress = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      selectionAsync();
    }
    showChrome();
    if (activeRouteName === "tasks") {
      emitOpenTodoComposer();
      return;
    }
    if (activeRouteName !== "index") {
      router.navigate("/(tabs)");
      requestAnimationFrame(() => {
        emitOpenMemoComposer();
      });
      return;
    }
    emitOpenMemoComposer();
  }, [activeRouteName, router, showChrome]);

  return (
    <Animated.View
      className="absolute right-0 bottom-0 left-0 items-center px-5"
      pointerEvents={isChromeVisible ? "box-none" : "none"}
      style={[{ paddingBottom: Math.max(insets.bottom, 12) }, animatedStyle]}
    >
      <View
        className="w-full flex-row items-center gap-3"
        onLayout={handleRowLayout}
        style={isTablet ? { maxWidth: 520 } : undefined}
      >
        <View
          className="flex-1 flex-row items-center gap-1 rounded-full border border-border bg-surface p-1"
          style={{
            boxShadow: "0 8px 20px rgba(0, 0, 0, 0.14)",
          }}
        >
          {state.routes.map((route, index) => (
            <FloatingTabItem
              isFocused={state.index === index}
              key={route.key}
              onNavigate={handleNavigate}
              route={route}
              showLabel={isTablet}
            />
          ))}
        </View>

        <Pressable
          accessibilityHint="Opens the new memo composer"
          accessibilityLabel="New memo"
          accessibilityRole="button"
          onPress={handleComposePress}
          onPressIn={handleComposePressIn}
          onPressOut={handleComposePressOut}
          pressRetentionOffset={16}
        >
          <Animated.View
            className="h-12 w-12 items-center justify-center rounded-full bg-accent"
            style={{
              boxShadow: "0 8px 16px rgba(0, 0, 0, 0.2)",
              transform: [
                { scale: isComposePressed && !reducedMotion ? 0.97 : 1 },
              ],
              transitionDuration: "120ms",
              transitionProperty: "transform",
              transitionTimingFunction: CSS_EASE_OUT,
            }}
          >
            <Ionicons color={accentForegroundColor} name="add" size={24} />
          </Animated.View>
        </Pressable>
      </View>
    </Animated.View>
  );
}

function TabsNavigator() {
  const renderTabBar = useCallback(
    (props: RouterTabBarProps) => <FloatingPillTabBar {...props} />,
    []
  );

  return (
    <Tabs
      screenOptions={{
        animation: "none",
        headerShown: false,
      }}
      tabBar={renderTabBar}
    >
      <Tabs.Screen name="index" options={{ title: "Memos" }} />
      <Tabs.Screen name="tasks" options={{ title: "Tasks" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

export default function TabsLayout() {
  return <TabsNavigator />;
}
