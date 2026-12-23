import { Ionicons } from "@expo/vector-icons";
import {
  INTEGRATION_PROVIDERS,
  type IntegrationProviderDefinition,
  type IntegrationProviderId,
} from "@kiroku/shared/utils/integrations";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Chip, Spinner, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, Text, TextInput, View } from "react-native";

import { Container } from "@/components/container";
import { NativeApiTokensSection } from "@/components/settings/api-tokens-section";
import { useServer } from "@/stores/server-store";
import type { ServerOrpc } from "@/utils/orpc";

function IntegrationCard({
  definition,
  hasKey,
  maskedKey,
  isSaving,
  isRemoving,
  onSave,
  onRemove,
}: {
  definition: IntegrationProviderDefinition;
  hasKey: boolean;
  maskedKey: string | null;
  isSaving: boolean;
  isRemoving: boolean;
  onSave: (provider: IntegrationProviderId, apiKey: string) => void;
  onRemove: (provider: IntegrationProviderId) => void;
}) {
  const [draftKey, setDraftKey] = useState("");
  const mutedColor = useThemeColor("muted");
  const busy = isSaving || isRemoving;

  const handleSavePress = useCallback(() => {
    const trimmed = draftKey.trim();
    if (!trimmed) {
      Alert.alert("API Key Required", `Enter a ${definition.name} API key.`);
      return;
    }
    onSave(definition.id, trimmed);
    setDraftKey("");
  }, [definition.id, definition.name, draftKey, onSave]);

  const handleRemovePress = useCallback(() => {
    Alert.alert(
      `Remove ${definition.name} Key`,
      "Are you sure you want to remove this API key?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => onRemove(definition.id),
        },
      ]
    );
  }, [definition.id, definition.name, onRemove]);

  const handleOpenDocs = useCallback(() => {
    Linking.openURL(definition.docsUrl).catch(() => undefined);
  }, [definition.docsUrl]);

  return (
    <View className="mb-4 rounded-2xl border border-border bg-surface p-4">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 flex-row items-center gap-2">
          <Text className="font-semibold text-base text-foreground">
            {definition.name}
          </Text>
          <Chip
            color={hasKey ? "success" : "default"}
            size="sm"
            variant="secondary"
          >
            <Chip.Label>
              {hasKey
                ? `Connected${maskedKey ? ` (${maskedKey})` : ""}`
                : "Not configured"}
            </Chip.Label>
          </Chip>
        </View>
        <Pressable
          accessibilityLabel={`Open ${definition.name} API docs`}
          accessibilityRole="link"
          className="flex-row items-center gap-1 py-1 active:opacity-70"
          onPress={handleOpenDocs}
        >
          <Text className="text-muted text-xs">Docs</Text>
          <Ionicons color={mutedColor} name="open-outline" size={13} />
        </Pressable>
      </View>

      <Text className="mt-1.5 text-muted text-xs leading-relaxed">
        {definition.description}
      </Text>

      <Text className="mt-3 mb-1.5 font-medium text-foreground text-xs">
        {definition.keyLabel}
      </Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        className="rounded-xl border border-border bg-background px-3 py-2.5 text-foreground text-sm"
        editable={!busy}
        onChangeText={setDraftKey}
        placeholder={
          hasKey
            ? "Enter a new key to replace saved key"
            : definition.placeholder
        }
        placeholderTextColor={mutedColor}
        secureTextEntry
        value={draftKey}
      />

      <View className="mt-3 flex-row items-center gap-2">
        <Button
          className="flex-1"
          isDisabled={busy || !draftKey.trim()}
          onPress={handleSavePress}
          size="sm"
        >
          <Button.Label>{hasKey ? "Update Key" : "Save Key"}</Button.Label>
        </Button>
        {hasKey ? (
          <Button
            isDisabled={busy}
            onPress={handleRemovePress}
            size="sm"
            variant="secondary"
          >
            <Button.Label>Remove</Button.Label>
          </Button>
        ) : null}
      </View>
    </View>
  );
}

function IntegrationsSettingsContent({
  orpc,
  serverUrl,
}: {
  orpc: ServerOrpc;
  serverUrl: string;
}) {
  const queryClient = useQueryClient();
  const { data: integrationsList } = useQuery(
    orpc.integrations.list.queryOptions()
  );

  const invalidateAll = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.integrations.list.queryKey(),
    });
  }, [orpc, queryClient]);

  const upsertMutation = useMutation({
    ...orpc.integrations.upsert.mutationOptions(),
    onSuccess: async () => {
      await invalidateAll();
      Alert.alert("Saved", "Integration API key saved.");
    },
    onError: (error) => {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to save API key"
      );
    },
  });

  const removeMutation = useMutation({
    ...orpc.integrations.remove.mutationOptions(),
    onSuccess: async () => {
      await invalidateAll();
      Alert.alert("Removed", "Integration API key removed.");
    },
    onError: (error) => {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to remove API key"
      );
    },
  });

  const handleSave = useCallback(
    (provider: IntegrationProviderId, apiKey: string) => {
      upsertMutation.mutate({ provider, apiKey });
    },
    [upsertMutation]
  );

  const handleRemove = useCallback(
    (provider: IntegrationProviderId) => {
      removeMutation.mutate({ provider });
    },
    [removeMutation]
  );

  const byProvider = new Map(
    (integrationsList ?? []).map((item) => [item.provider, item])
  );

  return (
    <Container className="p-5" contentContainerStyle={{ paddingBottom: 112 }}>
      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        API Keys
      </Text>
      <Text className="mb-4 px-1 text-muted text-xs leading-relaxed">
        Add API keys for external services to enrich link previews across your
        memos. Keys are stored on your Kiroku server database.
      </Text>

      {integrationsList === undefined ? (
        <View className="items-center py-8">
          <Spinner size="md" />
        </View>
      ) : (
        INTEGRATION_PROVIDERS.map((definition) => {
          const stored = byProvider.get(definition.id);
          return (
            <IntegrationCard
              definition={definition}
              hasKey={stored?.hasKey ?? false}
              isRemoving={
                removeMutation.isPending &&
                removeMutation.variables?.provider === definition.id
              }
              isSaving={
                upsertMutation.isPending &&
                upsertMutation.variables?.provider === definition.id
              }
              key={definition.id}
              maskedKey={stored?.maskedKey ?? null}
              onRemove={handleRemove}
              onSave={handleSave}
            />
          );
        })
      )}

      <NativeApiTokensSection orpc={orpc} serverUrl={serverUrl} />
    </Container>
  );
}

export default function IntegrationsSettingsScreen() {
  const { activeServer, orpc } = useServer();

  if (!(activeServer && orpc)) {
    return null;
  }

  return (
    <IntegrationsSettingsContent orpc={orpc} serverUrl={activeServer.url} />
  );
}
