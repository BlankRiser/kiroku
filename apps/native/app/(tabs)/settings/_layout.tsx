import { Stack } from "expo-router";
import { useThemeColor } from "heroui-native";

export default function SettingsStackLayout() {
  const foregroundColor = useThemeColor("foreground");
  const backgroundColor = useThemeColor("background");

  return (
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
      <Stack.Screen
        name="index"
        options={{
          title: "Settings",
          headerShown: false,
        }}
      />
      <Stack.Screen name="account" options={{ title: "Account" }} />
      <Stack.Screen name="appearance" options={{ title: "Appearance" }} />
      <Stack.Screen name="memo" options={{ title: "Memo Defaults" }} />
      <Stack.Screen name="integrations" options={{ title: "Integrations" }} />
      <Stack.Screen name="server" options={{ title: "Server" }} />
      <Stack.Screen name="about" options={{ title: "About" }} />
    </Stack>
  );
}
