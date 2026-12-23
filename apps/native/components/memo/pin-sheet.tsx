import { Ionicons } from "@expo/vector-icons";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import {
  Button,
  FieldError,
  Input,
  Label,
  Spinner,
  TextField,
  useThemeColor,
  useToast,
} from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import Animated, {
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { EASE_OUT } from "@/lib/animation-worklets";
import { usePrivacy } from "@/stores/privacy-store";

const SIX_DIGIT_REGEX = /^\d{6}$/;

export function PinSheet() {
  const { hasPin, showPinSheet, setShowPinSheet, setupPin, unlock } =
    usePrivacy();
  const { toast } = useToast();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const reducedMotion = useReducedMotion();

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openProgress = useSharedValue(0);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (showPinSheet) {
      shakeX.set(0);
      openProgress.set(0);
      openProgress.set(
        withTiming(1, {
          duration: 180,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        })
      );
    }
  }, [openProgress, shakeX, showPinSheet]);

  const triggerErrorFeedback = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      notificationAsync(NotificationFeedbackType.Error);
    }
    if (reducedMotion) {
      return;
    }
    shakeX.set(
      withSequence(
        withTiming(-6, { duration: 45, easing: EASE_OUT }),
        withTiming(6, { duration: 55, easing: EASE_OUT }),
        withTiming(-4, { duration: 55, easing: EASE_OUT }),
        withTiming(0, { duration: 65, easing: EASE_OUT })
      )
    );
  }, [reducedMotion, shakeX]);

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: openProgress.get(),
  }));

  const dialogAnimatedStyle = useAnimatedStyle(() => {
    const progress = openProgress.get();
    return {
      opacity: progress,
      transform: [
        { translateX: shakeX.get() },
        { scale: reducedMotion ? 1 : interpolate(progress, [0, 1], [0.95, 1]) },
      ],
    };
  });

  const handleClose = useCallback(() => {
    setPin("");
    setError(null);
    setShowPinSheet(false);
  }, [setShowPinSheet]);

  const handlePinChange = useCallback((value: string) => {
    setError(null);
    setPin(value.replace(/[^0-9]/g, "").slice(0, 6));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!SIX_DIGIT_REGEX.test(pin)) {
      setError("Enter a 6-digit numeric PIN");
      triggerErrorFeedback();
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      if (hasPin) {
        await unlock(pin);
        toast.show({ variant: "success", label: "Private memos unlocked" });
      } else {
        await setupPin(pin);
        await unlock(pin);
        toast.show({ variant: "success", label: "Privacy PIN configured" });
      }
      handleClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not verify PIN";
      setError(message);
      triggerErrorFeedback();
    } finally {
      setIsSubmitting(false);
    }
  }, [handleClose, hasPin, pin, setupPin, toast, triggerErrorFeedback, unlock]);

  return (
    <Modal
      animationType="none"
      onRequestClose={handleClose}
      transparent
      visible={showPinSheet}
    >
      <Animated.View
        className="flex-1 bg-black/50"
        style={backdropAnimatedStyle}
      >
        <Pressable
          className="flex-1 items-center justify-center px-6"
          onPress={handleClose}
        >
          <Animated.View
            className="w-full max-w-sm"
            style={dialogAnimatedStyle}
          >
            <Pressable
              className="w-full rounded-2xl border border-border bg-surface p-5"
              onPress={undefined}
            >
              <View className="mb-4 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2.5">
                  <Ionicons
                    color={foregroundColor}
                    name="lock-closed-outline"
                    size={20}
                  />
                  <Text className="font-semibold text-foreground text-lg">
                    {hasPin ? "Unlock Private Memos" : "Set Privacy PIN"}
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel="Close"
                  className="p-1 active:opacity-70"
                  onPress={handleClose}
                >
                  <Ionicons color={mutedColor} name="close" size={20} />
                </Pressable>
              </View>

              <Text className="mb-4 text-muted text-sm">
                {hasPin
                  ? "Enter your 6-digit PIN to reveal private memos in this session."
                  : "Choose a 6-digit PIN to protect your private memos."}
              </Text>

              <FieldError className="mb-3" isInvalid={!!error}>
                {error}
              </FieldError>

              <TextField className="mb-4">
                <Label>6-Digit PIN</Label>
                <Input
                  autoFocus
                  keyboardType="number-pad"
                  maxLength={6}
                  onChangeText={handlePinChange}
                  onSubmitEditing={handleSubmit}
                  placeholder="••••••"
                  returnKeyType="done"
                  secureTextEntry
                  value={pin}
                />
              </TextField>

              <View className="flex-row justify-end gap-2">
                <Button onPress={handleClose} size="sm" variant="secondary">
                  <Button.Label>Cancel</Button.Label>
                </Button>
                <Button
                  isDisabled={isSubmitting || pin.length !== 6}
                  onPress={handleSubmit}
                  size="sm"
                >
                  {isSubmitting ? (
                    <Spinner color="default" size="sm" />
                  ) : (
                    <Button.Label>
                      {hasPin ? "Unlock" : "Save PIN"}
                    </Button.Label>
                  )}
                </Button>
              </View>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}
