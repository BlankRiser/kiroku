import { Ionicons } from "@expo/vector-icons";
import { useForm } from "@tanstack/react-form";
import { router } from "expo-router";
import {
  Button,
  Card,
  Chip,
  FieldError,
  Input,
  type InputRef,
  Label,
  Spinner,
  Surface,
  TextField,
  useThemeColor,
  useToast,
} from "heroui-native";
import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import z from "zod";

import { Container } from "@/components/container";
import type { ServerInstance } from "@/lib/server-store";
import { normalizeServerUrl } from "@/lib/server-validation";
import { ENV } from "@/src/env";
import { useServer } from "@/stores/server-store";

const serverSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Server URL is required")
    .refine((value) => normalizeServerUrl(value).ok, {
      message: "Enter a valid http:// or https:// server URL",
    }),
  name: z.string().trim(),
});

function selectFormState(state: {
  errorMap: { onSubmit?: unknown };
  isSubmitting: boolean;
}) {
  return {
    isSubmitting: state.isSubmitting,
    validationError: getErrorMessage(state.errorMap.onSubmit),
  };
}

function getErrorMessage(error: unknown): string | null {
  if (!error) {
    return null;
  }
  if (typeof error === "string") {
    return error;
  }
  if (Array.isArray(error)) {
    for (const issue of error) {
      const message = getErrorMessage(issue);
      if (message) {
        return message;
      }
    }
    return null;
  }
  if (typeof error === "object" && error !== null) {
    const maybeError = error as { message?: unknown };
    if (typeof maybeError.message === "string") {
      return maybeError.message;
    }
  }
  return null;
}

function SavedServerCard({
  server,
  isActive,
  isConnecting,
  isBusy,
  onSelect,
  onRemove,
}: {
  server: ServerInstance;
  isActive: boolean;
  isConnecting: boolean;
  isBusy: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const mutedColor = useThemeColor("muted");
  const dangerColor = useThemeColor("danger");
  const foregroundColor = useThemeColor("foreground");

  const handleSelect = useCallback(() => {
    onSelect(server.id);
  }, [onSelect, server.id]);

  const handleRemove = useCallback(() => {
    onRemove(server.id);
  }, [onRemove, server.id]);

  return (
    <Card className="p-4" variant="secondary">
      <View className="flex-row items-center justify-between gap-3">
        <Pressable
          accessibilityLabel={`Select ${server.name}${isActive ? ", active" : ""}`}
          accessibilityRole="button"
          className="min-h-11 flex-1 justify-center active:opacity-70"
          disabled={isBusy}
          onPress={handleSelect}
        >
          <View className="flex-row items-center gap-2">
            <Text className="font-medium text-base text-foreground">
              {server.name}
            </Text>
            {isActive ? (
              <Chip color="success" size="sm" variant="secondary">
                <Chip.Label>Active</Chip.Label>
              </Chip>
            ) : null}
          </View>
          <Text className="mt-1 text-muted text-xs" numberOfLines={1}>
            {server.url}
          </Text>
        </Pressable>

        <View className="flex-row items-center gap-2">
          {isConnecting ? (
            <Spinner color="default" size="sm" />
          ) : (
            <Pressable
              accessibilityLabel={`Connect to ${server.name}`}
              accessibilityRole="button"
              className="min-h-11 min-w-11 items-center justify-center rounded-lg p-2 active:opacity-70"
              disabled={isBusy}
              onPress={handleSelect}
            >
              <Ionicons
                color={foregroundColor}
                name="arrow-forward-circle-outline"
                size={22}
              />
            </Pressable>
          )}
          <Pressable
            accessibilityLabel={`Remove ${server.name}`}
            accessibilityRole="button"
            className="min-h-11 min-w-11 items-center justify-center rounded-lg p-2 active:opacity-70"
            disabled={isBusy}
            onPress={handleRemove}
          >
            <Ionicons
              color={isBusy ? mutedColor : dangerColor}
              name="trash-outline"
              size={20}
            />
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

export default function ConnectServerScreen() {
  const { servers, activeServer, connectToServer, selectServer, removeServer } =
    useServer();
  const { toast } = useToast();
  const nameInputRef = useRef<InputRef>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);

  const defaultDevUrl = ENV.EXPO_PUBLIC_SERVER_URL?.trim() ?? "";

  const form = useForm({
    defaultValues: {
      url: "",
      name: "",
    },
    validators: {
      onSubmit: serverSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      setConnectionError(null);
      const result = await connectToServer({
        url: value.url,
        name: value.name,
      });

      if (!result.ok) {
        setConnectionError(result.error);
        toast.show({
          variant: "danger",
          label: result.error,
        });
        return;
      }

      formApi.reset();
      toast.show({
        variant: "success",
        label: `Connected to ${result.server.name}`,
      });
      router.replace("/auth");
    },
  });

  const handleSelectSavedServer = useCallback(
    async (serverId: string) => {
      setConnectionError(null);
      setConnectingId(serverId);
      try {
        const result = await selectServer(serverId, { validate: true });
        if (!result.ok) {
          setConnectionError(result.error);
          toast.show({
            variant: "danger",
            label: result.error,
          });
          return;
        }

        toast.show({
          variant: "success",
          label: `Connected to ${result.server.name}`,
        });
        router.replace("/auth");
      } finally {
        setConnectingId(null);
      }
    },
    [selectServer, toast]
  );

  const handleRemoveSavedServer = useCallback(
    (serverId: string) => {
      removeServer(serverId);
    },
    [removeServer]
  );

  const handleUseDefaultDevUrl = useCallback(() => {
    setConnectionError(null);
    form.setFieldValue("url", defaultDevUrl);
  }, [defaultDevUrl, form]);

  const handleFocusName = useCallback(() => {
    if (nameInputRef.current) {
      nameInputRef.current.focus();
    }
  }, []);

  return (
    <Container className="p-6" maxWidth={600}>
      <View className="mt-4 mb-6">
        <Text
          accessibilityRole="header"
          className="mb-2 font-bold text-3xl text-foreground"
        >
          Connect to Server
        </Text>
        <Text className="text-muted text-sm">
          Enter your self-hosted Kiroku server details to verify the connection
          before signing in.
        </Text>
      </View>

      <Surface className="rounded-lg p-4" variant="secondary">
        <Text className="mb-4 font-medium text-foreground">
          New Server Instance
        </Text>

        <form.Subscribe selector={selectFormState}>
          {({ isSubmitting, validationError }) => {
            const formError = connectionError || validationError;

            return (
              <>
                <FieldError className="mb-3" isInvalid={!!formError}>
                  {formError}
                </FieldError>

                <View className="gap-3">
                  <form.Field name="url">
                    {(field) => (
                      <TextField>
                        <Label>Server URL</Label>
                        <Input
                          autoCapitalize="none"
                          autoCorrect={false}
                          blurOnSubmit={false}
                          keyboardType="url"
                          onBlur={field.handleBlur}
                          onChangeText={field.handleChange}
                          onSubmitEditing={handleFocusName}
                          placeholder="http://192.168.1.10:3000"
                          returnKeyType="next"
                          textContentType="URL"
                          value={field.state.value}
                        />
                      </TextField>
                    )}
                  </form.Field>

                  <form.Field name="name">
                    {(field) => (
                      <TextField>
                        <Label>Label (Optional)</Label>
                        <Input
                          onBlur={field.handleBlur}
                          onChangeText={field.handleChange}
                          onSubmitEditing={form.handleSubmit}
                          placeholder="Home Lab, Work, etc."
                          ref={nameInputRef}
                          returnKeyType="go"
                          value={field.state.value}
                        />
                      </TextField>
                    )}
                  </form.Field>

                  {defaultDevUrl ? (
                    <Pressable
                      className="self-start rounded-md bg-default px-2.5 py-1.5 active:opacity-70"
                      onPress={handleUseDefaultDevUrl}
                    >
                      <Text className="text-muted text-xs">
                        Use configured URL: {defaultDevUrl}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Button
                    className="mt-1"
                    isDisabled={isSubmitting || connectingId !== null}
                    onPress={form.handleSubmit}
                  >
                    {isSubmitting ? (
                      <Spinner color="default" size="sm" />
                    ) : (
                      <Button.Label>Verify & Connect</Button.Label>
                    )}
                  </Button>
                </View>
              </>
            );
          }}
        </form.Subscribe>
      </Surface>

      {servers.length > 0 ? (
        <View className="mt-6">
          <Text className="mb-3 font-medium text-base text-foreground">
            Saved Servers
          </Text>
          <View className="gap-3">
            {servers.map((server) => (
              <SavedServerCard
                isActive={activeServer?.id === server.id}
                isBusy={connectingId !== null}
                isConnecting={connectingId === server.id}
                key={server.id}
                onRemove={handleRemoveSavedServer}
                onSelect={handleSelectSavedServer}
                server={server}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Container>
  );
}
