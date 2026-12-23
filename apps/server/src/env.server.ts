import "varlock/auto-load";
import { z } from "zod";

import type { CoercedEnvSchema } from "./env";

const optionalNonEmptyString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional()
);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  CORS_ORIGIN: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  S3_ENDPOINT: optionalNonEmptyString,
  S3_REGION: optionalNonEmptyString.default("us-east-1"),
  S3_BUCKET: optionalNonEmptyString.default("kiroku-media"),
  S3_ACCESS_KEY_ID: optionalNonEmptyString,
  S3_SECRET_ACCESS_KEY: optionalNonEmptyString,
  S3_CONSOLE_URL: optionalNonEmptyString,
});

export const ENV: Readonly<CoercedEnvSchema> = envSchema.parse(process.env);
