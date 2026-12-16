import { getTagHexColor } from "@kiroku/shared/constants/tags";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";

export function TagBadge({
  tagId,
  name,
  color,
  isSelected = false,
  onPress,
  onPressId,
}: {
  tagId?: string;
  name: string;
  color: string;
  isSelected?: boolean;
  onPress?: () => void;
  onPressId?: (id: string) => void;
}) {
  const hex = getTagHexColor(color);

  const handlePress = useCallback(() => {
    if (onPressId && tagId) {
      onPressId(tagId);
      return;
    }
    onPress?.();
  }, [onPress, onPressId, tagId]);

  const content = (
    <View
      className="flex-row items-center gap-1.5 rounded-full border px-2.5 py-1"
      style={{
        backgroundColor: isSelected ? `${hex}30` : `${hex}18`,
        borderColor: isSelected ? hex : `${hex}45`,
      }}
    >
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} />
      <Text
        className="font-medium text-xs"
        numberOfLines={1}
        style={{ color: hex }}
      >
        #{name}
      </Text>
    </View>
  );

  if (onPress || onPressId) {
    return (
      <Pressable
        accessibilityLabel={`Tag ${name}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        className="active:opacity-70"
        hitSlop={6}
        onPress={handlePress}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}
