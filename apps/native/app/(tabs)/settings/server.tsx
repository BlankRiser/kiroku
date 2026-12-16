import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Button, Chip, useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { useServer } from "@/contexts/server-context";
import type { ServerInstance } from "@/lib/server-store";
import type { ServerOrpc } from "@/utils/orpc";

function ServerSettingsContent({
  server,
  serversCount,
  orpc,
  onDisconnect,
}: {
  server: ServerInstance;
  serversCount: number;
  orpc: ServerOrpc;
  onDisconnect: () => Promise<void>;
}) {
  const { data: healthData, status: healthStatus } = useQuery(
    orpc.healthCheck.queryOptions()
  );
  const dangerColor = useThemeColor("danger");
  const isOnline = healthData === "OK";
  const isChecking = healthStatus === "pending";

  const handleManageServers = useCallback(() => {
    router.push("/connect");
  }, []);

  const handleDisconnect = useCallback(() => {
    onDisconnect();
  }, [onDisconnect]);

  let statusLabel = "Offline";
  let statusColor: "success" | "danger" | "default" = "danger";
  if (isChecking) {
    statusLabel = "Checking";
    statusColor = "default";
  } else if (isOnline) {
    statusLabel = "Connected";
    statusColor = "success";
  }

  return (
    <Container className="p-5" contentContainerStyle={{ paddingBottom: 112 }}>
      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Active Instance
      </Text>
      <View className="mb-6 rounded-xl border border-border bg-surface p-4">
        <View className="mb-3 flex-row items-center justify-between gap-2">
          <View className="flex-1">
            <Text className="font-medium text-base text-foreground">
              {server.name}
            </Text>
            <Text className="mt-0.5 text-muted text-xs" numberOfLines={1}>
              {server.url}
            </Text>
          </View>
          <Chip color={statusColor} size="sm" variant="secondary">
            <Chip.Label>{statusLabel}</Chip.Label>
          </Chip>
        </View>

        <View className="flex-row items-center justify-between border-border border-t pt-3">
          <Text className="text-muted text-xs">
            {serversCount} saved {serversCount === 1 ? "server" : "servers"}
          </Text>
          <Button onPress={handleManageServers} size="sm" variant="secondary">
            <Button.Label>Switch or Add Server</Button.Label>
          </Button>
        </View>
      </View>

      <Text
        accessibilityRole="header"
        className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider"
      >
        Connection
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-surface">
        <Pressable
          accessibilityLabel="Disconnect Server"
          accessibilityRole="button"
          className="min-h-12 flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
          onPress={handleDisconnect}
        >
          <Ionicons color={dangerColor} name="unlink-outline" size={20} />
          <View className="flex-1">
            <Text className="font-medium text-base text-danger">
              Disconnect Server
            </Text>
            <Text className="text-muted text-xs">
              Return to the server connection screen (keeps saved servers)
            </Text>
          </View>
        </Pressable>
      </View>
    </Container>
  );
}

export default function ServerSettingsScreen() {
  const { activeServer, servers, orpc, disconnectServer } = useServer();

  if (!(activeServer && orpc)) {
    return null;
  }

  return (
    <ServerSettingsContent
      onDisconnect={disconnectServer}
      orpc={orpc}
      server={activeServer}
      serversCount={servers.length}
    />
  );
}
