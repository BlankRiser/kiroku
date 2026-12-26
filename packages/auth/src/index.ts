import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { expo } from "@better-auth/expo";
import type { Database } from "@kiroku/db";
import * as schema from "@kiroku/db/schema/auth";
import { isAllowedOrigin, parseCorsOrigins } from "@kiroku/shared/utils/origins";
import { betterAuth } from "better-auth";

export type AuthConfig = {
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  CORS_ORIGIN: string;
};

export function createAuth(
  env: AuthConfig,
  database: Database,
  desktopOrigins: readonly string[] = [],
  beforeDeleteUser?: (userId: string) => Promise<void>
) {
  const isHttps = env.BETTER_AUTH_URL.startsWith("https://");
  const corsOrigins = parseCorsOrigins(env.CORS_ORIGIN);
  const staticTrustedOrigins = [
    ...corsOrigins,
    ...desktopOrigins,
    "kiroku://",
    "exp://",
    "http://localhost:8081",
  ];

  return betterAuth({
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
    trustedOrigins: (request) => {
      const requestOrigin = request?.headers.get("origin");
      if (
        !isHttps &&
        requestOrigin &&
        isAllowedOrigin(requestOrigin, staticTrustedOrigins, true)
      ) {
        return [...staticTrustedOrigins, requestOrigin];
      }
      return staticTrustedOrigins;
    },
    emailAndPassword: { enabled: true },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await beforeDeleteUser?.(user.id);
        },
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        sameSite: isHttps ? "none" : "lax",
        secure: isHttps,
        httpOnly: true,
      },
    },
    plugins: [expo()],
  });
}

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
