import { useQueryClient } from "@tanstack/react-query";
import {
  type ShareIntent,
  type ShareIntentFile,
  useShareIntent,
} from "expo-share-intent";
import { useToast } from "heroui-native";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useServer } from "@/contexts/server-context";
import type { ServerAuthClient } from "@/lib/auth-client";
import type { ServerOrpc } from "@/utils/orpc";

interface UploadResponse {
  error?: string;
  filename?: string;
  mimeType?: string;
  url?: string;
}

const DEFAULT_MAX_UPLOAD_MB = 15;

async function uploadSharedFile({
  serverUrl,
  authClient,
  file,
  maxUploadSizeMb,
}: {
  serverUrl: string;
  authClient: ServerAuthClient;
  file: ShareIntentFile;
  maxUploadSizeMb: number;
}): Promise<string> {
  const maxBytes = maxUploadSizeMb * 1024 * 1024;
  if (typeof file.size === "number" && file.size > maxBytes) {
    throw new Error(
      `"${file.fileName || "File"}" exceeds your ${maxUploadSizeMb} MB limit`
    );
  }

  const formData = new FormData();
  formData.append("file", {
    uri: file.path,
    name: file.fileName || "attachment",
    type: file.mimeType || "application/octet-stream",
  } as unknown as Blob);

  const headers: Record<string, string> = {};
  if (Platform.OS !== "web") {
    const cookies = await authClient.getCookie();
    if (cookies) {
      headers.Cookie = cookies;
    }
  }

  const response = await globalThis.fetch(`${serverUrl}/api/uploads`, {
    method: "POST",
    headers,
    body: formData,
    credentials: Platform.OS === "web" ? "include" : "omit",
  });

  const payload = (await response.json()) as UploadResponse;
  if (!(response.ok && payload.url)) {
    throw new Error(payload.error || "Could not upload shared file");
  }

  const filename = payload.filename || file.fileName || "attachment";
  const mimeType = payload.mimeType || file.mimeType || "";
  if (mimeType.startsWith("image/")) {
    return `![${filename}](${payload.url})`;
  }
  return `[${filename}](${payload.url})`;
}

async function fetchShareMemoDefaults(orpc: ServerOrpc) {
  try {
    const { maxUploadSizeMb, defaultTagId, defaultMemoPrivate } =
      await orpc.preferences.getMemoDefaults.call({});
    return {
      maxUploadSizeMb: maxUploadSizeMb ?? DEFAULT_MAX_UPLOAD_MB,
      defaultTagId,
      defaultMemoPrivate,
    };
  } catch {
    return {
      maxUploadSizeMb: DEFAULT_MAX_UPLOAD_MB,
      defaultTagId: null,
      defaultMemoPrivate: false,
    };
  }
}

async function buildSharedMemoContent({
  shareIntent,
  serverUrl,
  authClient,
  maxUploadSizeMb,
}: {
  shareIntent: ShareIntent;
  serverUrl: string;
  authClient: ServerAuthClient;
  maxUploadSizeMb: number;
}): Promise<string> {
  const contentParts: string[] = [];
  const rawText = shareIntent.text?.trim() ?? "";
  const rawWebUrl = shareIntent.webUrl?.trim() ?? "";

  if (rawText) {
    contentParts.push(rawText);
  }
  if (rawWebUrl && !rawText.includes(rawWebUrl)) {
    contentParts.push(rawWebUrl);
  }

  const sharedFiles = shareIntent.files ?? [];
  if (sharedFiles.length > 0) {
    const uploadedAttachments = await Promise.all(
      sharedFiles.map((file) =>
        uploadSharedFile({
          serverUrl,
          authClient,
          file,
          maxUploadSizeMb,
        })
      )
    );
    contentParts.push(...uploadedAttachments);
  }

  return contentParts.join("\n\n").trim();
}

function AuthenticatedShareIntentProcessor({
  serverUrl,
  authClient,
  orpc,
}: {
  serverUrl: string;
  authClient: ServerAuthClient;
  orpc: ServerOrpc;
}) {
  const { data: session } = authClient.useSession();
  const { hasShareIntent, shareIntent, resetShareIntent, error } =
    useShareIntent({
      resetOnBackground: true,
    });
  const { toast } = useToast();
  const qc = useQueryClient();
  const isProcessingRef = useRef(false);

  useEffect(() => {
    if (error) {
      toast.show({ variant: "danger", label: error });
      resetShareIntent();
    }
  }, [error, resetShareIntent, toast]);

  useEffect(() => {
    if (!(hasShareIntent && session?.user && !isProcessingRef.current)) {
      return;
    }

    isProcessingRef.current = true;

    async function processShareIntent() {
      try {
        const defaults = await fetchShareMemoDefaults(orpc);
        const finalContent = await buildSharedMemoContent({
          shareIntent,
          serverUrl,
          authClient,
          maxUploadSizeMb: defaults.maxUploadSizeMb,
        });

        if (!finalContent) {
          return;
        }

        await orpc.memos.create.call({
          content: finalContent,
          tagIds: defaults.defaultTagId ? [defaults.defaultTagId] : undefined,
          isPrivate: defaults.defaultMemoPrivate,
        });

        await qc.invalidateQueries();
        toast.show({
          variant: "success",
          label: "Saved to Kiroku",
        });
      } catch (err) {
        toast.show({
          variant: "danger",
          label:
            err instanceof Error
              ? err.message
              : "Could not save shared content",
        });
      } finally {
        isProcessingRef.current = false;
        resetShareIntent();
      }
    }

    processShareIntent();
  }, [
    authClient,
    hasShareIntent,
    orpc,
    qc,
    resetShareIntent,
    serverUrl,
    session?.user,
    shareIntent,
    toast,
  ]);

  return null;
}

export function ShareIntentHandler() {
  const { activeServer, authClient, orpc } = useServer();

  if (!(activeServer && authClient && orpc)) {
    return null;
  }

  return (
    <AuthenticatedShareIntentProcessor
      authClient={authClient}
      orpc={orpc}
      serverUrl={activeServer.url}
    />
  );
}
