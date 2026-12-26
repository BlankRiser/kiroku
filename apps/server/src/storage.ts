import { mkdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import { ENV } from "./env.server";

const UPLOADS_ROOT = path.resolve(process.cwd(), ".kiroku-uploads");
const TRAILING_SLASH_REGEX = /\/$/;
const UNSAFE_FILENAME_REGEX = /[^a-zA-Z0-9._-]/g;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webm": "audio/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
};

let cachedClient: S3Client | null = null;
let bucketVerified = false;

export function isS3Configured(): boolean {
  return Boolean(
    ENV.S3_ENDPOINT && ENV.S3_ACCESS_KEY_ID && ENV.S3_SECRET_ACCESS_KEY
  );
}

function getBucketName(): string {
  return ENV.S3_BUCKET || "kiroku-media";
}

function getS3Client(): S3Client {
  if (cachedClient) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    endpoint: ENV.S3_ENDPOINT,
    region: ENV.S3_REGION || "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: ENV.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: ENV.S3_SECRET_ACCESS_KEY ?? "",
    },
  });
  return cachedClient;
}

async function ensureS3Bucket(): Promise<void> {
  if (bucketVerified) {
    return;
  }
  const client = getS3Client();
  const bucket = getBucketName();
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    bucketVerified = true;
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    bucketVerified = true;
  }
}

export function getMimeTypeForFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export async function uploadMediaFile(params: {
  bytes: Uint8Array;
  contentType: string;
  storedName: string;
  userId: string;
}): Promise<void> {
  if (isS3Configured()) {
    await ensureS3Bucket();
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getBucketName(),
        Key: `${params.userId}/${params.storedName}`,
        Body: params.bytes,
        ContentType: params.contentType,
      })
    );
    return;
  }

  const userDir = path.join(UPLOADS_ROOT, params.userId);
  await mkdir(userDir, { recursive: true });
  await writeFile(path.join(userDir, params.storedName), params.bytes);
}

export async function readMediaFile(params: {
  filename: string;
  userId: string;
}): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const fallbackContentType = getMimeTypeForFilename(params.filename);

  if (isS3Configured()) {
    try {
      const client = getS3Client();
      const result = await client.send(
        new GetObjectCommand({
          Bucket: getBucketName(),
          Key: `${params.userId}/${params.filename}`,
        })
      );
      if (result.Body) {
        const bytes = await result.Body.transformToByteArray();
        return {
          bytes,
          contentType: result.ContentType || fallbackContentType,
        };
      }
    } catch {
      // Fall through to local disk fallback if object predates S3 config
    }
  }

  try {
    const filePath = path.join(UPLOADS_ROOT, params.userId, params.filename);
    const bytes = await readFile(filePath);
    return { bytes, contentType: fallbackContentType };
  } catch {
    return null;
  }
}

export async function deleteMediaFile(params: {
  filename: string;
  userId: string;
}): Promise<void> {
  const safeUser = path
    .basename(params.userId)
    .replace(UNSAFE_FILENAME_REGEX, "_");
  const safeFile = path
    .basename(params.filename)
    .replace(UNSAFE_FILENAME_REGEX, "_");

  if (isS3Configured()) {
    try {
      const client = getS3Client();
      await client.send(
        new DeleteObjectCommand({
          Bucket: getBucketName(),
          Key: `${safeUser}/${safeFile}`,
        })
      );
    } catch {
      // Ignore S3 deletion errors so DB deletion is not blocked
    }
  }

  try {
    await unlink(path.join(UPLOADS_ROOT, safeUser, safeFile));
  } catch {
    // Ignore missing local files
  }
}

export async function deleteUserMedia(userId: string): Promise<void> {
  const safeUser = path.basename(userId).replace(UNSAFE_FILENAME_REGEX, "_");
  if (!safeUser || safeUser === "." || safeUser === "..") {
    throw new Error("Invalid user ID for media deletion");
  }

  if (isS3Configured()) {
    const client = getS3Client();
    const prefix = `${safeUser}/`;
    let continuationToken: string | undefined;

    do {
      const result = await client.send(
        new ListObjectsV2Command({
          Bucket: getBucketName(),
          ContinuationToken: continuationToken,
          Prefix: prefix,
        })
      );
      const keys = (result.Contents ?? [])
        .map((object) => object.Key)
        .filter((key): key is string => key?.startsWith(prefix) ?? false);

      if (keys.length > 0) {
        const deletion = await client.send(
          new DeleteObjectsCommand({
            Bucket: getBucketName(),
            Delete: { Objects: keys.map((Key) => ({ Key })) },
          })
        );

        if (deletion.Errors?.length) {
          throw new Error("Could not delete all account media files");
        }
      }

      continuationToken = result.IsTruncated
        ? result.NextContinuationToken
        : undefined;
      if (result.IsTruncated && !continuationToken) {
        throw new Error("Could not continue listing account media files");
      }
    } while (continuationToken);
  }

  await rm(path.join(UPLOADS_ROOT, safeUser), { force: true, recursive: true });
}

export function getStorageInfo(): {
  bucket: string;
  bucketUrl: string | null;
  provider: "s3" | "local";
} {
  const bucket = getBucketName();
  const s3Active = isS3Configured();
  let bucketUrl: string | null = null;
  if (s3Active) {
    if (ENV.S3_CONSOLE_URL) {
      bucketUrl = ENV.S3_CONSOLE_URL;
    } else if (ENV.S3_ENDPOINT) {
      bucketUrl = `${ENV.S3_ENDPOINT.replace(TRAILING_SLASH_REGEX, "")}/${bucket}`;
    }
  }

  return {
    provider: s3Active ? "s3" : "local",
    bucket,
    bucketUrl,
  };
}
