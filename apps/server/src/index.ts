import path from "node:path";
import { cors } from "@elysiajs/cors";
import { appRouter } from "@kiroku/api/routers/index";
import { runMigrations } from "@kiroku/db";
import { LOCAL_WORKSPACE_USER_ID } from "@kiroku/db/memos";
import { getUserMemoDefaults } from "@kiroku/db/preferences";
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
    .get("/", () => "OK")
    .listen(3000, () => {
      console.log("Server is running on http://localhost:3000");
    });
}

main().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
