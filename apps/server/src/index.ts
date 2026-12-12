import { cors } from "@elysiajs/cors";
import { appRouter } from "@kiroku/api/routers/index";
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
import { auth } from "./services";

const TWEET_ID_REGEX = /^\d{1,30}$/;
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
  .get("/", () => "OK")
  .listen(3000, () => {
    console.log("Server is running on http://localhost:3000");
  });
