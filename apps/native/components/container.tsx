import { cn } from "heroui-native";
import type { PropsWithChildren } from "react";
import {
  ScrollView,
  type ScrollViewProps,
  View,
  type ViewProps,
} from "react-native";
import Animated, { type AnimatedProps } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useResponsive } from "@/lib/use-responsive";

const AnimatedView = Animated.createAnimatedComponent(View);

type Props = AnimatedProps<ViewProps> & {
  className?: string;
  contentContainerStyle?: ScrollViewProps["contentContainerStyle"];
  isScrollable?: boolean;
  maxWidth?: number | false;
  scrollViewProps?: Omit<ScrollViewProps, "contentContainerStyle">;
};

export function Container({
  children,
  className,
  contentContainerStyle,
  isScrollable = true,
  maxWidth,
  scrollViewProps,
  ...props
}: PropsWithChildren<Props>) {
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsive();
  const resolvedMaxWidth =
    maxWidth === false ? undefined : (maxWidth ?? contentMaxWidth);

  return (
    <AnimatedView
      className={cn("flex-1 bg-background", className)}
      style={{
        paddingBottom: insets.bottom,
      }}
      {...props}
    >
      {isScrollable ? (
        <ScrollView
          contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          {...scrollViewProps}
        >
          {resolvedMaxWidth ? (
            <View
              style={{
                width: "100%",
                maxWidth: resolvedMaxWidth,
                alignSelf: "center",
              }}
            >
              {children}
            </View>
          ) : (
            children
          )}
        </ScrollView>
      ) : (
        <View
          className="flex-1"
          style={
            resolvedMaxWidth
              ? {
                  width: "100%",
                  maxWidth: resolvedMaxWidth,
                  alignSelf: "center",
                }
              : undefined
          }
        >
          {children}
        </View>
      )}
    </AnimatedView>
  );
}
