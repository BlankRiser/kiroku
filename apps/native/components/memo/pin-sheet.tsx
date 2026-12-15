import { Ionicons } from "@expo/vector-icons";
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
import { useCallback, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import { usePrivacy } from "@/contexts/privacy-context";

const SIX_DIGIT_REGEX = /^\d{6}$/;

export function PinSheet() {
  const { hasPin, showPinSheet, setShowPinSheet, setupPin, unlock } =
    usePrivacy();
  const { toast } = useToast();
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    } finally {
      setIsSubmitting(false);
    }
  }, [handleClose, hasPin, pin, setupPin, toast, unlock]);

  return (
    <Modal
      animationType="fade"
      onRequestClose={handleClose}
      transparent
      visible={showPinSheet}
    >
      <Pressable
        className="flex-1 items-center justify-center bg-black/50 px-6"
        onPress={handleClose}
      >
        <Pressable
          className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5"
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
                <Button.Label>{hasPin ? "Unlock" : "Save PIN"}</Button.Label>
              )}
            </Button>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
