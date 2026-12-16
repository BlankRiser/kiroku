import { router } from "expo-router";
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
import {
  type ComposerAttachment,
  emitOpenMemoComposer,
} from "@/lib/memo-compose-events";
import type { ServerOrpc } from "@/utils/orpc";

interface UploadResponse {
  error?: string;
  filename?: string;
  mimeType?: string;
  url?: string;
}

const DEFAULT_MAX_UPLOAD_MB = 15;

function normalizeNativeFileUri(path: string): string {
  if (path.startsWith("/")) {
    return `file://${path}`;
  }
  return path;
}

function uploadViaXhr({
  url,
  headers,
  formData,
}: {
  url: string;
  headers: Record<string, string>;
  formData: FormData;
}): Promise<{ ok: boolean; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }
    xhr.onload = () => {
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        text: xhr.responseText ?? "",
      });
    };
    xhr.onerror = () => {
      reject(new Error("Network error while uploading shared file"));
    };
    xhr.send(formData);
  });
}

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
}): Promise<ComposerAttachment> {
  const maxBytes = maxUploadSizeMb * 1024 * 1024;
  if (typeof file.size === "number" && file.size > maxBytes) {
    throw new Error(
      `"${file.fileName || "File"}" exceeds your ${maxUploadSizeMb} MB limit`
    );
  }

  const filename = file.fileName || "attachment";
  const mimeType = file.mimeType || "application/octet-stream";
  const uploadUrl = `${serverUrl}/api/uploads`;

  let responseOk = false;
  let payload: UploadResponse = {};

  if (Platform.OS === "web") {
    const fileResponse = await globalThis.fetch(file.path);
    const blob = await fileResponse.blob();
    const formData = new FormData();
    formData.append("file", blob, filename);

    const response = await globalThis.fetch(uploadUrl, {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    responseOk = response.ok;
    payload = (await response.json()) as UploadResponse;
  } else {
    const formData = new FormData();
    formData.append("file", {
      uri: normalizeNativeFileUri(file.path),
      name: filename,
      type: mimeType,
    } as unknown as Blob);

    const headers: Record<string, string> = {};
    const cookies = await authClient.getCookie();
    if (cookies) {
      headers.Cookie = cookies;
    }

    const result = await uploadViaXhr({
      url: uploadUrl,
      headers,
      formData,
    });
    responseOk = result.ok;
    if (result.text) {
      payload = JSON.parse(result.text) as UploadResponse;
    }
  }

  if (!(responseOk && payload.url)) {
    throw new Error(payload.error || "Could not upload shared file");
  }

  const resolvedFilename = payload.filename || filename;
  const resolvedMimeType = payload.mimeType || mimeType;
  return {
    id: `${payload.url}-${resolvedFilename}`,
    url: payload.url,
    filename: resolvedFilename,
    mimeType: resolvedMimeType,
  };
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

async function buildSharedMemoDraft({
  shareIntent,
  serverUrl,
  authClient,
  maxUploadSizeMb,
}: {
  shareIntent: ShareIntent;
  serverUrl: string;
  authClient: ServerAuthClient;
  maxUploadSizeMb: number;
}): Promise<{ attachments: ComposerAttachment[]; content: string }> {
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
  const attachments =
    sharedFiles.length > 0
      ? await Promise.all(
          sharedFiles.map((file) =>
            uploadSharedFile({
              serverUrl,
              authClient,
              file,
              maxUploadSizeMb,
            })
          )
        )
      : [];

  return {
    content: contentParts.join("\n\n").trim(),
    attachments,
  };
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
        const draft = await buildSharedMemoDraft({
          shareIntent,
          serverUrl,
          authClient,
          maxUploadSizeMb: defaults.maxUploadSizeMb,
        });

        if (!draft.content && draft.attachments.length === 0) {
          return;
        }

        router.navigate("/(tabs)");
        emitOpenMemoComposer({
          content: draft.content,
          attachments: draft.attachments,
          tagId: defaults.defaultTagId,
          isPrivate: defaults.defaultMemoPrivate,
        });
      } catch (err) {
        toast.show({
          variant: "danger",
          label:
            err instanceof Error
              ? err.message
              : "Could not process shared content",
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
