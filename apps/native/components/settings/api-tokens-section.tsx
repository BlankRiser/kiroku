import { Ionicons } from "@expo/vector-icons";
import {
  API_TOKEN_SCOPES,
  type ApiTokenScope,
  type ApiTokenSummary,
} from "@kiroku/shared/schemas/api-token";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Chip, Spinner, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Alert, Pressable, Share, Text, TextInput, View } from "react-native";

import type { ServerOrpc } from "@/utils/orpc";

const SCOPE_LABELS: Record<ApiTokenScope, string> = {
  "memos:write": "Create memos & webhooks",
  "memos:read": "Read memos",
  "todos:write": "Create tasks",
};

async function copyOrShareText(text: string): Promise<boolean> {
  try {
    const clipboard = await import("expo-clipboard");
    await clipboard.setStringAsync(text);
    return true;
  } catch {
    try {
      await Share.share({ message: text });
    } catch {
      // Ignore share errors
    }
    return false;
  }
}

function NativeScopeChip({
  accentColor,
  active,
  onToggle,
  scope,
}: {
  accentColor: string;
  active: boolean;
  onToggle: (scope: ApiTokenScope) => void;
  scope: ApiTokenScope;
}) {
  const handlePress = useCallback(() => {
    onToggle(scope);
  }, [onToggle, scope]);

  return (
    <Pressable
      className={`rounded-xl border px-3 py-1.5 active:opacity-75 ${
        active ? "border-accent bg-accent/15" : "border-border bg-background"
      }`}
      onPress={handlePress}
    >
      <Text
        className="font-mono font-semibold text-xs"
        style={active ? { color: accentColor } : undefined}
      >
        {scope}
      </Text>
      <Text className="text-[10px] text-muted">{SCOPE_LABELS[scope]}</Text>
    </Pressable>
  );
}

function NativeTokenRow({
  dangerColor,
  onRevoke,
  token,
}: {
  dangerColor: string;
  onRevoke: (id: string, name: string) => void;
  token: ApiTokenSummary;
}) {
  const handlePress = useCallback(() => {
    onRevoke(token.id, token.name);
  }, [onRevoke, token.id, token.name]);

  return (
    <View className="flex-row items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3.5">
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text
            className="font-semibold text-foreground text-sm"
            numberOfLines={1}
          >
            {token.name}
          </Text>
          <Text className="font-mono text-[11px] text-muted">
            {token.tokenPrefix}…
          </Text>
        </View>
        <View className="mt-1.5 flex-row flex-wrap gap-1.5">
          {token.scopes.map((scope) => (
            <Chip key={scope} size="sm" variant="secondary">
              <Chip.Label>{scope}</Chip.Label>
            </Chip>
          ))}
        </View>
      </View>

      <Pressable
        accessibilityLabel={`Revoke ${token.name}`}
        accessibilityRole="button"
        className="min-h-9 min-w-9 items-center justify-center rounded-xl border border-border bg-background p-2 active:opacity-70"
        onPress={handlePress}
      >
        <Ionicons color={dangerColor} name="trash-outline" size={16} />
      </Pressable>
    </View>
  );
}

export function NativeApiTokensSection({
  orpc,
  serverUrl,
}: {
  orpc: ServerOrpc;
  serverUrl: string;
}) {
  const queryClient = useQueryClient();
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");
  const dangerColor = useThemeColor("danger");

  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<ApiTokenScope[]>([
    "memos:write",
  ]);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);

  const tokensQuery = useQuery(orpc.apiTokens.list.queryOptions());

  const invalidateTokens = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.apiTokens.list.queryKey(),
    });
  }, [orpc, queryClient]);

  const createMutation = useMutation({
    ...orpc.apiTokens.create.mutationOptions(),
    onSuccess: async (data) => {
      setName("");
      setRevealedToken(data.token);
      await invalidateTokens();
    },
    onError: (error) => {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Could not create API token"
      );
    },
  });

  const revokeMutation = useMutation({
    ...orpc.apiTokens.revoke.mutationOptions(),
    onSuccess: async () => {
      await invalidateTokens();
    },
    onError: (error) => {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Could not revoke API token"
      );
    },
  });

  const handleToggleScope = useCallback((scope: ApiTokenScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : [...prev, scope]
    );
  }, []);

  const handleCreate = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert("Name Required", "Enter a name for this API token.");
      return;
    }
    if (selectedScopes.length === 0) {
      Alert.alert("Scope Required", "Select at least one scope.");
      return;
    }
    createMutation.mutate({ name: trimmed, scopes: selectedScopes });
  }, [createMutation, name, selectedScopes]);

  const handleRevoke = useCallback(
    (id: string, tokenName: string) => {
      Alert.alert(
        `Revoke "${tokenName}"?`,
        "Automations using this token will stop working immediately.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Revoke",
            style: "destructive",
            onPress: () => revokeMutation.mutate({ id }),
          },
        ]
      );
    },
    [revokeMutation]
  );

  const handleCopyRevealed = useCallback(async () => {
    if (!revealedToken) {
      return;
    }
    const copied = await copyOrShareText(revealedToken);
    if (copied) {
      Alert.alert("Copied", "API token copied to clipboard.");
    }
  }, [revealedToken]);

  const handleDismissRevealed = useCallback(() => {
    setRevealedToken(null);
  }, []);

  const sampleToken = revealedToken ?? "krk_your_token_here";
  const tokens = tokensQuery.data;

  return (
    <View className="mt-4">
      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        API Tokens &amp; Webhooks
      </Text>
      <Text className="mb-4 px-1 text-muted text-xs leading-relaxed">
        Create scoped tokens for Raycast, Telegram Bot, iOS Shortcuts, and
        Android automation.
      </Text>

      {revealedToken ? (
        <View className="mb-4 rounded-2xl border border-accent bg-surface p-4">
          <Text className="font-semibold text-foreground text-sm">
            Copy your new token now
          </Text>
          <Text className="mt-1 text-muted text-xs">
            For security, this token will not be shown again.
          </Text>
          <View className="mt-2.5 rounded-xl border border-border bg-background p-2.5">
            <Text className="font-mono text-foreground text-xs" selectable>
              {revealedToken}
            </Text>
          </View>
          <View className="mt-3 flex-row gap-2">
            <Button className="flex-1" onPress={handleCopyRevealed} size="sm">
              <Button.Label>Copy Token</Button.Label>
            </Button>
            <Button
              onPress={handleDismissRevealed}
              size="sm"
              variant="secondary"
            >
              <Button.Label>Dismiss</Button.Label>
            </Button>
          </View>
        </View>
      ) : null}

      <View className="mb-4 rounded-2xl border border-border bg-surface p-4">
        <Text className="mb-1.5 font-medium text-foreground text-xs">
          New Token Name
        </Text>
        <TextInput
          autoCapitalize="words"
          className="rounded-xl border border-border bg-background px-3 py-2.5 text-foreground text-sm"
          editable={!createMutation.isPending}
          onChangeText={setName}
          placeholder="e.g. Raycast, Telegram, Android Tasker"
          placeholderTextColor={mutedColor}
          value={name}
        />

        <Text className="mt-3 mb-1.5 font-medium text-foreground text-xs">
          Scopes
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {API_TOKEN_SCOPES.map((scope) => (
            <NativeScopeChip
              accentColor={accentColor}
              active={selectedScopes.includes(scope)}
              key={scope}
              onToggle={handleToggleScope}
              scope={scope}
            />
          ))}
        </View>

        <Button
          className="mt-3"
          isDisabled={
            createMutation.isPending ||
            !name.trim() ||
            selectedScopes.length === 0
          }
          onPress={handleCreate}
          size="sm"
        >
          {createMutation.isPending ? (
            <Spinner size="sm" />
          ) : (
            <Button.Label>Create Token</Button.Label>
          )}
        </Button>
      </View>

      {tokens === undefined ? (
        <View className="items-center py-4">
          <Spinner size="sm" />
        </View>
      ) : null}
      {tokens && tokens.length === 0 ? (
        <View className="mb-4 rounded-2xl border border-border border-dashed p-4">
          <Text className="text-center text-muted text-xs">
            No active API tokens yet.
          </Text>
        </View>
      ) : null}
      {tokens && tokens.length > 0 ? (
        <View className="mb-4 gap-2.5">
          {tokens.map((token) => (
            <NativeTokenRow
              dangerColor={dangerColor}
              key={token.id}
              onRevoke={handleRevoke}
              token={token}
            />
          ))}
        </View>
      ) : null}

      <View className="rounded-2xl border border-border bg-surface p-4">
        <Text className="font-semibold text-foreground text-sm">
          Webhook Endpoints
        </Text>
        <Text className="mt-1 text-muted text-xs">
          POST Memos (Raycast, iOS Shortcuts, Android):
        </Text>
        <Text
          className="mt-1 rounded-lg bg-background p-2 font-mono text-[11px] text-foreground"
          selectable
        >
          {`${serverUrl}/api/v1/memos`}
        </Text>
        <Text className="mt-2.5 text-muted text-xs">
          Telegram Bot Webhook URL:
        </Text>
        <Text
          className="mt-1 rounded-lg bg-background p-2 font-mono text-[11px] text-foreground"
          selectable
        >
          {`${serverUrl}/api/webhooks/telegram?token=${sampleToken}`}
        </Text>
      </View>
    </View>
  );
}
