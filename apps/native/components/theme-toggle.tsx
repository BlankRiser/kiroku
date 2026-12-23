import { Ionicons } from "@expo/vector-icons";
import { ImpactFeedbackStyle, impactAsync } from "expo-haptics";
import { useCallback } from "react";
import { Platform, Pressable } from "react-native";
import { withUniwind } from "uniwind";

import { useAppTheme } from "@/stores/theme-store";

const StyledIonicons = withUniwind(Ionicons);

export function ThemeToggle() {
  const { toggleTheme, isLight } = useAppTheme();

  const handlePress = useCallback(() => {
    if (Platform.OS === "ios") {
      impactAsync(ImpactFeedbackStyle.Light);
    }
    toggleTheme();
  }, [toggleTheme]);

  return (
    <Pressable className="px-2.5" onPress={handlePress}>
      <StyledIonicons
        className="text-foreground"
        name={isLight ? "moon" : "sunny"}
        size={20}
      />
    </Pressable>
  );
}
