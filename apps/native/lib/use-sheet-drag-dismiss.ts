import { ImpactFeedbackStyle, impactAsync } from "expo-haptics";
import { useCallback, useEffect, useMemo } from "react";
import { type LayoutChangeEvent, Platform } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import {
  Extrapolation,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { EASE_OUT, project, rubberband } from "@/lib/animation-worklets";

const DEFAULT_SHEET_HEIGHT = 420;

export function useSheetDragDismiss({
  isOpen,
  onClose,
  disabled = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  disabled?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const sheetHeight = useSharedValue(DEFAULT_SHEET_HEIGHT);
  const translateY = useSharedValue(DEFAULT_SHEET_HEIGHT);
  const contextY = useSharedValue(0);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    if (reducedMotion) {
      translateY.set(0);
      return;
    }
    const startOffset = sheetHeight.get();
    translateY.set(startOffset);
    translateY.set(
      withSpring(0, {
        duration: 300,
        dampingRatio: 0.88,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [isOpen, reducedMotion, sheetHeight, translateY]);

  const handleSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const measured = Math.ceil(event.nativeEvent.layout.height);
      if (measured > 0) {
        sheetHeight.set(measured);
      }
    },
    [sheetHeight]
  );

  const dismiss = useCallback(() => {
    if (reducedMotion) {
      onClose();
      return;
    }
    const target = sheetHeight.get();
    translateY.set(
      withTiming(
        target,
        {
          duration: 200,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(onClose);
          }
        }
      )
    );
  }, [onClose, reducedMotion, sheetHeight, translateY]);

  const triggerSnapHaptic = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      impactAsync(ImpactFeedbackStyle.Light);
    }
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetY([-10, 10])
        .onStart(() => {
          contextY.set(translateY.get());
        })
        .onUpdate((event) => {
          const next = contextY.get() + event.translationY;
          const height = sheetHeight.get();
          translateY.set(next >= 0 ? next : rubberband(next, height));
        })
        .onEnd((event) => {
          const height = sheetHeight.get();
          const projected = translateY.get() + project(event.velocityY);
          if (projected > height * 0.4) {
            translateY.set(
              withSpring(
                height,
                {
                  duration: 300,
                  dampingRatio: 1,
                  velocity: event.velocityY,
                  overshootClamping: true,
                  reduceMotion: ReduceMotion.System,
                },
                (finished) => {
                  if (finished) {
                    scheduleOnRN(onClose);
                  }
                }
              )
            );
          } else {
            translateY.set(
              withSpring(0, {
                duration: 300,
                dampingRatio: 0.8,
                velocity: event.velocityY,
                reduceMotion: ReduceMotion.System,
              })
            );
            scheduleOnRN(triggerSnapHaptic);
          }
        }),
    [contextY, disabled, onClose, sheetHeight, translateY, triggerSnapHaptic]
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateY.get(),
      [0, sheetHeight.get()],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  return {
    backdropAnimatedStyle,
    dismiss,
    handleSheetLayout,
    panGesture,
    sheetAnimatedStyle,
  };
}
