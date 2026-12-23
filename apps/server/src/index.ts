import path from "node:path";
import { cors } from "@elysiajs/cors";
import { appRouter } from "@kiroku/api/routers/index";
import { runMigrations } from "@kiroku/db";
import { type VerifiedApiToken, verifyApiToken } from "@kiroku/db/api-tokens";
import {
  createMemo,
  exportMemosForCsv,
  LOCAL_WORKSPACE_USER_ID,
  listMemos,
} from "@kiroku/db/memos";
import { getUserMemoDefaults } from "@kiroku/db/preferences";
import { isUserPrivateUnlocked } from "@kiroku/db/privacy";
import { createTodo } from "@kiroku/db/todos";
import type { ApiTokenScope } from "@kiroku/shared/schemas/api-token";
import {
  MEMO_STATUS_VALUES,
  type MemoStatus,
} from "@kiroku/shared/schemas/memo";
import {
  isAllowedOrigin,
  parseCorsOrigins,
} from "@kiroku/shared/utils/origins";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { Elysia } from "elysia";
import { strToU8, zipSync } from "fflate";
import { getTweet, type Tweet } from "react-tweet/api";

import { createContext } from "./context";
import { ENV } from "./env.server";
import { auth, db } from "./services";
import {
  getMimeTypeForFilename,
  getStorageInfo,
  readMediaFile,
  uploadMediaFile,
} from "./storage";

const TWEET_ID_REGEX = /^\d{1,30}$/;
const UNSAFE_FILENAME_REGEX = /[^a-zA-Z0-9._-]/g;
const BEARER_HEADER_REGEX = /^Bearer\s+(.+)$/i;
const LEADING_HASH_REGEX = /^#+/;
const UPLOAD_URL_REGEX =
  /https?:\/\/[^\s)>\]"']+\/api\/uploads\/([^/\s)>\]"']+)\/([^\s?#)>\]"']+)/g;

function extractRawApiToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    const match = BEARER_HEADER_REGEX.exec(authHeader.trim());
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  const apiKeyHeader = request.headers.get("x-api-key")?.trim();
  if (apiKeyHeader) {
    return apiKeyHeader;
  }
  try {
    const url = new URL(request.url);
    const queryToken = url.searchParams.get("token")?.trim();
    if (queryToken) {
      return queryToken;
    }
  } catch {
    // Ignore malformed URL
  }
  return null;
}

async function authenticateScopedRequest(
  request: Request,
  requiredScope: ApiTokenScope
): Promise<VerifiedApiToken | Response> {
  const rawToken = extractRawApiToken(request);
  if (!rawToken) {
    return Response.json(
      { error: "Missing API token. Provide Authorization: Bearer <token>." },
      { status: 401 }
    );
  }
  const verified = await verifyApiToken(db, rawToken, requiredScope);
  if (!verified) {
    return Response.json(
      { error: `Invalid, expired, or missing scope (${requiredScope}).` },
      { status: 403 }
    );
  }
  return verified;
}

function appendTagsToContent(
  content: string,
  tags?: readonly string[]
): string {
  if (!tags || tags.length === 0) {
    return content;
  }
  const normalizedTags: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim().replace(LEADING_HASH_REGEX, "");
    if (clean && !content.toLowerCase().includes(`#${clean.toLowerCase()}`)) {
      normalizedTags.push(`#${clean}`);
    }
  }
  if (normalizedTags.length === 0) {
    return content;
  }
  return `${content.trimEnd()}\n\n${normalizedTags.join(" ")}`;
}

function resolveUploadOrigin(request: Request): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (forwardedHost) {
    const proto =
      forwardedProto ||
      (ENV.BETTER_AUTH_URL.startsWith("https://") ? "https" : "http");
    return `${proto}://${forwardedHost}`;
  }

  if (
    ENV.NODE_ENV === "production" ||
    ENV.BETTER_AUTH_URL.startsWith("https://")
  ) {
    return new URL(ENV.BETTER_AUTH_URL).origin;
  }

  return new URL(request.url).origin;
}
async function parseMemoWebhookBody(request: Request): Promise<
  | {
      content: string;
      isPrivate: boolean;
      parentId: string | null;
    }
  | Response
> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    const content = (await request.text()).trim();
    if (!content) {
      return Response.json(
        { error: "Memo content cannot be empty." },
        { status: 400 }
      );
    }
    return { content, isPrivate: false, parentId: null };
  }

  const body = (await request.json().catch(() => null)) as {
    content?: unknown;
    isPrivate?: unknown;
    parentId?: unknown;
    tags?: unknown;
  } | null;

  if (!body || typeof body.content !== "string") {
    return Response.json(
      { error: "JSON body must include a string 'content' field." },
      { status: 400 }
    );
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.filter((item): item is string => typeof item === "string")
    : undefined;
  const content = appendTagsToContent(body.content.trim(), tags);
  if (!content) {
    return Response.json(
      { error: "Memo content cannot be empty." },
      { status: 400 }
    );
  }

  return {
    content,
    isPrivate: typeof body.isPrivate === "boolean" ? body.isPrivate : false,
    parentId:
      typeof body.parentId === "string" && body.parentId.trim()
        ? body.parentId.trim()
        : null,
  };
}

async function resolveVaultAuth(
  request: Request
): Promise<{ privateUnlocked: boolean; userId: string } | Response> {
  const rawToken = extractRawApiToken(request);
  if (rawToken) {
    const verified = await verifyApiToken(db, rawToken, "memos:read");
    if (!verified) {
      return Response.json(
        { error: "Invalid API token or missing memos:read scope." },
        { status: 403 }
      );
    }
    return { userId: verified.userId, privateUnlocked: false };
  }

  const session = await auth.api.getSession({ headers: request.headers });
  const userId = session?.user?.id ?? LOCAL_WORKSPACE_USER_ID;
  const privateToken =
    request.headers.get("x-kiroku-private-token") ?? undefined;
  let privateUnlocked = false;
  if (session?.user?.id && privateToken) {
    privateUnlocked = await isUserPrivateUnlocked(
      db,
      session.user.id,
      privateToken,
      ENV.BETTER_AUTH_SECRET
    );
  }
  return { userId, privateUnlocked };
}

async function buildMarkdownVaultZip(
  userId: string,
  privateUnlocked: boolean
): Promise<Uint8Array> {
  const exported = await exportMemosForCsv(db, userId, { privateUnlocked });
  const archiveFiles: Record<string, Uint8Array> = {};
  const mediaToLoad = new Map<
    string,
    { archivePath: string; safeFile: string; safeUser: string }
  >();

  for (const item of exported.memos) {
    const datePrefix = item.createdAt.slice(0, 10);
    const shortId = item.id.slice(0, 8);
    const mdPath = `memos/${datePrefix}_${shortId}.md`;

    let body = item.content;
    UPLOAD_URL_REGEX.lastIndex = 0;
    let urlMatch = UPLOAD_URL_REGEX.exec(item.content);
    while (urlMatch !== null) {
      const [fullUrl, rawUserId, rawFilename] = urlMatch;
      if (rawUserId && rawFilename) {
        const safeUser = path
          .basename(decodeURIComponent(rawUserId))
          .replace(UNSAFE_FILENAME_REGEX, "_");
        const safeFile = path
          .basename(decodeURIComponent(rawFilename))
          .replace(UNSAFE_FILENAME_REGEX, "_");
        const archivePath = `media/${safeFile}`;
        body = body.replaceAll(fullUrl, `../${archivePath}`);
        if (!mediaToLoad.has(archivePath)) {
          mediaToLoad.set(archivePath, { archivePath, safeFile, safeUser });
        }
      }
      urlMatch = UPLOAD_URL_REGEX.exec(item.content);
    }

    const tagNames = item.tags.map((t) => `"${t.name.replaceAll('"', '\\"')}"`);
    const frontmatter = [
      "---",
      `id: "${item.id}"`,
      `createdAt: "${item.createdAt}"`,
      `updatedAt: "${item.updatedAt}"`,
      `pinned: ${item.isPinned}`,
      `private: ${item.isPrivate}`,
      `tags: [${tagNames.join(", ")}]`,
      "---",
      "",
      body,
      "",
    ].join("\n");

    archiveFiles[mdPath] = strToU8(frontmatter);
  }

  const loadedMedia = await Promise.all(
    Array.from(mediaToLoad.values()).map(async (entry) => ({
      archivePath: entry.archivePath,
      media: await readMediaFile({
        userId: entry.safeUser,
        filename: entry.safeFile,
      }),
    }))
  );

  for (const item of loadedMedia) {
    if (item.media) {
      archiveFiles[item.archivePath] = item.media.bytes;
    }
  }

  return zipSync(archiveFiles, { level: 6 });
}

const TWEET_CACHE_TTL_MS = 1000 * 60 * 10;
const TWEET_CACHE_MAX_ENTRIES = 200;
const tweetCache = new Map<
  string,
  { expiresAt: number; tweet: Tweet | null }
>();

async function fetchCachedTweet(
  tweetId: string
): Promise<{ found: boolean; tweet: Tweet | null }> {
  const now = Date.now();
  const cached = tweetCache.get(tweetId);
  if (cached && cached.expiresAt > now) {
    return { found: Boolean(cached.tweet), tweet: cached.tweet };
  }

  const tweet = (await getTweet(tweetId)) ?? null;
  if (tweetCache.size >= TWEET_CACHE_MAX_ENTRIES) {
    const oldestKey = tweetCache.keys().next().value;
    if (oldestKey) {
      tweetCache.delete(oldestKey);
    }
  }
  tweetCache.set(tweetId, {
    expiresAt: now + TWEET_CACHE_TTL_MS,
    tweet,
  });
  return { found: Boolean(tweet), tweet };
}

const rpcHandler = new RPCHandler(appRouter, {
  interceptors: [
    onError((error) => {
      console.error(error);
    }),
  ],
});
const apiHandler = new OpenAPIHandler(appRouter, {
  plugins: [
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
    }),
  ],
  interceptors: [
    onError((error) => {
      console.error(error);
    }),
  ],
});

async function main(): Promise<void> {
  if (process.argv.includes("--healthcheck")) {
    try {
      const response = await fetch("http://127.0.0.1:3000/");
      process.exit(response.ok ? 0 : 1);
    } catch {
      process.exit(1);
    }
  }

  const migrationsDir = process.env.MIGRATIONS_DIR;
  if (migrationsDir) {
    await runMigrations(db, migrationsDir);
  }

  const allowLocalHttp = !ENV.BETTER_AUTH_URL.startsWith("https://");
  const corsOrigins = parseCorsOrigins(ENV.CORS_ORIGIN);

  new Elysia()
    .use(
      cors({
        origin: (request) => {
          const requestOrigin = request.headers.get("origin");
          if (!requestOrigin) {
            return true;
          }
          return isAllowedOrigin(requestOrigin, corsOrigins, allowLocalHttp);
        },
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "x-kiroku-private-token",
        ],
        credentials: true,
      })
    )
    .all("/api/auth/*", (context) => {
      const { request, status } = context;
      if (["POST", "GET"].includes(request.method)) {
        return auth.handler(request);
      }
      return status(405);
    })
    .all(
      "/rpc*",
      async (context) => {
        const { response } = await rpcHandler.handle(context.request, {
          prefix: "/rpc",
          context: await createContext({ context }),
        });
        return response ?? new Response("Not Found", { status: 404 });
      },
      {
        parse: "none",
      }
    )
    .all(
      "/api-reference*",
      async (context) => {
        const { response } = await apiHandler.handle(context.request, {
          prefix: "/api-reference",
          context: await createContext({ context }),
        });
        return response ?? new Response("Not Found", { status: 404 });
      },
      {
        parse: "none",
      }
    )
    .get("/api/tweet/:id", async ({ params }) => {
      if (!TWEET_ID_REGEX.test(params.id)) {
        return Response.json({ error: "Invalid tweet ID" }, { status: 400 });
      }

      try {
        const { found, tweet } = await fetchCachedTweet(params.id);
        if (!found) {
          return Response.json({ data: null }, { status: 404 });
        }
        return Response.json(
          { data: tweet },
          {
            headers: {
              "Cache-Control": "public, max-age=300",
            },
            status: 200,
          }
        );
      } catch (error) {
        return Response.json(
          {
            error:
              error instanceof Error ? error.message : "Could not load tweet",
          },
          { status: 400 }
        );
      }
    })
    .post(
      "/api/uploads",
      async ({ request }) => {
        const session = await auth.api.getSession({ headers: request.headers });
        const userId = session?.user?.id ?? LOCAL_WORKSPACE_USER_ID;
        const safeUserId = path
          .basename(userId)
          .replace(UNSAFE_FILENAME_REGEX, "_");

        const { maxUploadSizeMb } = await getUserMemoDefaults(db, userId);
        const maxUploadBytes = maxUploadSizeMb * 1024 * 1024;

        const formData = await request.formData();
        const file = formData.get("file");
        if (!(file instanceof File)) {
          return Response.json({ error: "Missing file" }, { status: 400 });
        }
        if (file.size <= 0 || file.size > maxUploadBytes) {
          return Response.json(
            { error: `File must be between 1 byte and ${maxUploadSizeMb} MB` },
            { status: 400 }
          );
        }

        const originalName = path.basename(file.name || "attachment");
        const safeName =
          originalName.replace(UNSAFE_FILENAME_REGEX, "_") || "attachment";
        const storedName = `${crypto.randomUUID().slice(0, 8)}-${safeName}`;
        const contentType = file.type || getMimeTypeForFilename(originalName);
        const bytes = new Uint8Array(await file.arrayBuffer());

        try {
          await uploadMediaFile({
            userId: safeUserId,
            storedName,
            bytes,
            contentType,
          });
        } catch (error) {
          console.error("Media upload failed:", error);
          return Response.json(
            {
              error:
                error instanceof Error ? error.message : "Media upload failed",
            },
            { status: 500 }
          );
        }

        const origin = resolveUploadOrigin(request);
        const fileUrl = `${origin}/api/uploads/${encodeURIComponent(safeUserId)}/${encodeURIComponent(storedName)}`;

        return Response.json({
          url: fileUrl,
          filename: originalName,
          mimeType: contentType,
          size: file.size,
        });
      },
      {
        parse: "none",
      }
    )
    .get("/api/uploads/:userId/:filename", async ({ params, query }) => {
      const safeUserId = path
        .basename(params.userId)
        .replace(UNSAFE_FILENAME_REGEX, "_");
      const safeFilename = path
        .basename(params.filename)
        .replace(UNSAFE_FILENAME_REGEX, "_");
      const result = await readMediaFile({
        userId: safeUserId,
        filename: safeFilename,
      });
      if (!result) {
        return new Response("Not Found", { status: 404 });
      }
      const headers: Record<string, string> = {
        "Content-Type": result.contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      };
      if (query.download === "1" || query.download === "true") {
        headers["Content-Disposition"] =
          `attachment; filename="${safeFilename}"`;
      }
      return new Response(new Uint8Array(result.bytes), { headers });
    })
    .get("/api/storage-info", () => Response.json(getStorageInfo()))
    .post(
      "/api/v1/memos",
      async ({ request }) => {
        const authResult = await authenticateScopedRequest(
          request,
          "memos:write"
        );
        if (authResult instanceof Response) {
          return authResult;
        }

        const parsed = await parseMemoWebhookBody(request);
        if (parsed instanceof Response) {
          return parsed;
        }

        const memo = await createMemo(db, authResult.userId, parsed, {
          privateUnlocked: false,
        });
        return Response.json({ ok: true, memo }, { status: 201 });
      },
      { parse: "none" }
    )
    .get("/api/v1/memos", async ({ request, query }) => {
      const authResult = await authenticateScopedRequest(request, "memos:read");
      if (authResult instanceof Response) {
        return authResult;
      }

      const rawLimit = Number(query.limit ?? 20);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
        : 20;
      const rawStatus = query.status ?? "active";
      const status: MemoStatus = (
        MEMO_STATUS_VALUES as readonly string[]
      ).includes(rawStatus)
        ? (rawStatus as MemoStatus)
        : "active";
      const search = query.search?.trim() || undefined;

      const result = await listMemos(
        db,
        authResult.userId,
        { limit, status, search },
        { privateUnlocked: false }
      );
      return Response.json({ ok: true, ...result });
    })
    .post(
      "/api/v1/todos",
      async ({ request }) => {
        const authResult = await authenticateScopedRequest(
          request,
          "todos:write"
        );
        if (authResult instanceof Response) {
          return authResult;
        }

        const body = (await request.json().catch(() => null)) as {
          deadline?: unknown;
          notes?: unknown;
          scheduledDate?: unknown;
          title?: unknown;
        } | null;

        const title = typeof body?.title === "string" ? body.title.trim() : "";
        if (!title) {
          return Response.json(
            { error: "JSON body must include a non-empty 'title' field." },
            { status: 400 }
          );
        }

        const todo = await createTodo(db, authResult.userId, {
          title,
          notes: typeof body?.notes === "string" ? body.notes : undefined,
          deadline:
            typeof body?.deadline === "string" ? body.deadline : undefined,
          scheduledDate:
            typeof body?.scheduledDate === "string"
              ? body.scheduledDate
              : undefined,
        });
        return Response.json({ ok: true, todo }, { status: 201 });
      },
      { parse: "none" }
    )
    .post(
      "/api/webhooks/telegram",
      async ({ request }) => {
        const authResult = await authenticateScopedRequest(
          request,
          "memos:write"
        );
        if (authResult instanceof Response) {
          return authResult;
        }

        const update = (await request.json().catch(() => null)) as {
          channel_post?: { caption?: string; text?: string };
          edited_message?: { caption?: string; text?: string };
          message?: { caption?: string; text?: string };
        } | null;

        const messageObj =
          update?.message ?? update?.channel_post ?? update?.edited_message;
        const text = (messageObj?.text ?? messageObj?.caption ?? "").trim();

        if (!text) {
          return Response.json({ ok: true, skipped: true });
        }

        const memo = await createMemo(
          db,
          authResult.userId,
          { content: text },
          { privateUnlocked: false }
        );
        return Response.json({ ok: true, memoId: memo.id });
      },
      { parse: "none" }
    )
    .get("/api/export/vault", async ({ request }) => {
      const authResult = await resolveVaultAuth(request);
      if (authResult instanceof Response) {
        return authResult;
      }

      const zipBytes = await buildMarkdownVaultZip(
        authResult.userId,
        authResult.privateUnlocked
      );
      const dateStr = new Date().toISOString().slice(0, 10);
      return new Response(Buffer.from(zipBytes), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="kiroku-vault-${dateStr}.zip"`,
          "Cache-Control": "no-store",
        },
      });
    })
    .get("/", () => "OK")
    .listen(3000, () => {
      console.log("Server is running on http://localhost:3000");
    });
}

main().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
