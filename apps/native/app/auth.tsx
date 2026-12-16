import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Button, Card, Chip, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { SignIn } from "@/components/sign-in";
import { SignUp } from "@/components/sign-up";
import { useServer } from "@/contexts/server-context";

type AuthMode = "sign-in" | "sign-up";

export default function AuthScreen() {
  const { activeServer } = useServer();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const successColor = useThemeColor("success");

  const handleSwitchServer = useCallback(() => {
    router.push("/connect");
  }, []);

  const handleSelectSignIn = useCallback(() => {
    setMode("sign-in");
  }, []);

  const handleSelectSignUp = useCallback(() => {
    setMode("sign-up");
  }, []);

  if (!activeServer) {
    return null;
  }

  return (
    <Container className="p-6" maxWidth={520}>
      <View className="mt-2 mb-6">
        <Text
          accessibilityRole="header"
          className="mb-1 font-bold text-3xl text-foreground"
        >
          Kiroku
        </Text>
        <Text className="text-muted text-sm">
          Sign in or create an account on your connected server.
        </Text>
      </View>

      <Card className="mb-6 p-4" variant="secondary">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Ionicons
                color={successColor}
                name="checkmark-circle"
                size={18}
              />
              <Text className="font-medium text-foreground">
                {activeServer.name}
              </Text>
              <Chip color="success" size="sm" variant="secondary">
                <Chip.Label>Connected</Chip.Label>
              </Chip>
            </View>
            <Text className="mt-1 text-muted text-xs" numberOfLines={1}>
              {activeServer.url}
            </Text>
          </View>
          <Button onPress={handleSwitchServer} size="sm" variant="secondary">
            <Button.Label>Switch</Button.Label>
          </Button>
        </View>
      </Card>

      <View accessibilityRole="tablist" className="mb-4 flex-row gap-2">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === "sign-in" }}
          className={`min-h-11 flex-1 items-center justify-center rounded-lg py-2.5 ${
            mode === "sign-in" ? "bg-accent" : "bg-default"
          }`}
          onPress={handleSelectSignIn}
        >
          <Text
            className={`font-medium text-sm ${
              mode === "sign-in" ? "text-accent-foreground" : "text-muted"
            }`}
          >
            Sign In
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === "sign-up" }}
          className={`min-h-11 flex-1 items-center justify-center rounded-lg py-2.5 ${
            mode === "sign-up" ? "bg-accent" : "bg-default"
          }`}
          onPress={handleSelectSignUp}
        >
          <Text
            className={`font-medium text-sm ${
              mode === "sign-up" ? "text-accent-foreground" : "text-muted"
            }`}
          >
            Create Account
          </Text>
        </Pressable>
      </View>

      {mode === "sign-in" ? <SignIn /> : <SignUp />}
    </Container>
  );
}
