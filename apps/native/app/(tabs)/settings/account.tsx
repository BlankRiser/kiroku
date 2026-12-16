import { Ionicons } from "@expo/vector-icons";
import {
  Button,
  Input,
  Label,
  Spinner,
  Surface,
  TextField,
  useThemeColor,
  useToast,
} from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { useServer } from "@/contexts/server-context";
import type { ServerAuthClient } from "@/lib/auth-client";
import { queryClient } from "@/utils/orpc";

function AccountSettingsContent({
  authClient,
}: {
  authClient: ServerAuthClient;
}) {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const dangerColor = useThemeColor("danger");

  const currentName = session?.user?.name ?? "";
  const email = session?.user?.email ?? "";

  const [name, setName] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setName(currentName);
  }, [currentName]);

  const trimmedName = name.trim();
  const isUnchanged = trimmedName === currentName.trim();

  const handleSaveName = useCallback(async () => {
    if (!trimmedName) {
      toast.show({
        variant: "danger",
        label: "Display name cannot be empty",
      });
      return;
    }

    setIsSaving(true);
    try {
      const result = await authClient.updateUser({ name: trimmedName });
      if (result.error) {
        toast.show({
          variant: "danger",
          label: result.error.message ?? "Could not update display name",
        });
        return;
      }
      toast.show({
        variant: "success",
        label: "Display name updated",
      });
    } catch (error) {
      toast.show({
        variant: "danger",
        label:
          error instanceof Error
            ? error.message
            : "Could not update display name",
      });
    } finally {
      setIsSaving(false);
    }
  }, [authClient, trimmedName, toast]);

  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    queryClient.clear();
  }, [authClient]);

  return (
    <Container className="p-5" contentContainerStyle={{ paddingBottom: 112 }}>
      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Profile
      </Text>
      <Surface
        className="mb-6 rounded-xl border border-border p-4"
        variant="secondary"
      >
        <View className="gap-3">
          <TextField>
            <Label>Display Name</Label>
            <Input
              onChangeText={setName}
              placeholder="Your name"
              returnKeyType="done"
              value={name}
            />
          </TextField>

          <TextField>
            <Label>Email</Label>
            <Input editable={false} value={email} />
          </TextField>

          <Button
            className="mt-1 self-start"
            isDisabled={isSaving || isUnchanged || !trimmedName}
            onPress={handleSaveName}
            size="sm"
          >
            {isSaving ? (
              <Spinner color="default" size="sm" />
            ) : (
              <Button.Label>Save Changes</Button.Label>
            )}
          </Button>
        </View>
      </Surface>

      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Session
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-surface">
        <Pressable
          accessibilityLabel={`Sign Out of ${email || "this account"}`}
          accessibilityRole="button"
          className="min-h-12 flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
          onPress={handleSignOut}
        >
          <Ionicons color={dangerColor} name="log-out-outline" size={20} />
          <View className="flex-1">
            <Text className="font-medium text-base text-danger">Sign Out</Text>
            <Text className="text-muted text-xs">
              Sign out of {email || "this account"} on this server
            </Text>
          </View>
        </Pressable>
      </View>
    </Container>
  );
}

export default function AccountSettingsScreen() {
  const { authClient } = useServer();

  if (!authClient) {
    return null;
  }

  return <AccountSettingsContent authClient={authClient} />;
}
