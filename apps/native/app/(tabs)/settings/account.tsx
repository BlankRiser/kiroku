import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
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
import { useServer } from "@/stores/server-store";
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
  const [deletePassword, setDeletePassword] = useState("");
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] =
    useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const handleDeleteAccount = useCallback(async () => {
    if (!deletePassword) {
      toast.show({
        variant: "danger",
        label: "Enter your password to confirm account deletion",
      });
      return;
    }

    setIsDeleting(true);
    try {
      const result = await authClient.deleteUser({ password: deletePassword });
      if (result.error) {
        toast.show({
          variant: "danger",
          label: result.error.message ?? "Could not delete account",
        });
        return;
      }

      setDeletePassword("");
      setIsDeleteConfirmationOpen(false);
      queryClient.clear();
      toast.show({
        variant: "success",
        label: "Your account and its data have been deleted",
      });
      router.replace("/auth");
    } catch (error) {
      toast.show({
        variant: "danger",
        label:
          error instanceof Error ? error.message : "Could not delete account",
      });
    } finally {
      setIsDeleting(false);
    }
  }, [authClient, deletePassword, toast]);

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

      <Text
        accessibilityRole="header"
        className="mt-6 mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Delete Account
      </Text>
      <Surface
        className="rounded-xl border border-danger/30 p-4"
        variant="secondary"
      >
        <View className="gap-3">
          <Text className="text-muted text-sm">
            Permanently delete your account and its data from this Kiroku
            server. This action cannot be undone.
          </Text>
          {isDeleteConfirmationOpen ? (
            <>
              <TextField>
                <Label>Confirm with your password</Label>
                <Input
                  autoComplete="current-password"
                  onChangeText={setDeletePassword}
                  placeholder="Account password"
                  secureTextEntry
                  value={deletePassword}
                />
              </TextField>
              <View className="flex-row gap-2">
                <Button
                  isDisabled={isDeleting}
                  onPress={() => {
                    setDeletePassword("");
                    setIsDeleteConfirmationOpen(false);
                  }}
                  size="sm"
                  variant="secondary"
                >
                  <Button.Label>Cancel</Button.Label>
                </Button>
                <Button
                  isDisabled={isDeleting || !deletePassword}
                  onPress={handleDeleteAccount}
                  size="sm"
                  variant="danger"
                >
                  {isDeleting ? (
                    <Spinner color="default" size="sm" />
                  ) : (
                    <Button.Label>Permanently Delete</Button.Label>
                  )}
                </Button>
              </View>
            </>
          ) : (
            <Button
              className="self-start"
              onPress={() => setIsDeleteConfirmationOpen(true)}
              size="sm"
              variant="danger"
            >
              <Button.Label>Delete Account</Button.Label>
            </Button>
          )}
        </View>
      </Surface>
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
